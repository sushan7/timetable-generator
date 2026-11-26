import { useState, useRef, useMemo, useCallback } from 'react';
import {
  Sparkles,
  Layers,
  FileCheck,
  BarChart2,
  Lock,
  Unlock,
  User,
  Building,
} from 'lucide-react';
import type {
  Faculty,
  Batch,
  Allocation,
  DayOfWeek,
  TimetableStatus,
  UnfilledSlot,
  ScheduleWarning,
  FrozenViolation,
  WeekQuotaFitReport,
} from '../types';
import {
  calculateDetailedCapacityAnalysis,
  calculateWeekQuotaFit,
} from '../utils/scheduler';
import { storage } from '../utils/storage';
import { SECTIONS, groupBatchesBySection } from '../utils/sections';
import { isFacultyAbsent } from '../utils/validation';
import { generateDayValidationReport } from '../utils/validationReport';
import { useTimetableQuota } from '../hooks/useTimetableQuota';
import { useTimetableHistory } from '../hooks/useTimetableHistory';
import { useTimetableGeneration } from '../hooks/useTimetableGeneration';
import { useTimetableExport } from '../hooks/useTimetableExport';
import { useSlotEditing } from '../hooks/useSlotEditing';
import SlotEditModal from '../components/timetable/SlotEditModal';
import { ValidationReportModal } from '../components/timetable/ValidationReportModal';
import { CapacityPreCheckModal } from '../components/timetable/CapacityPreCheckModal';
import { WeekQuotaFitModal } from '../components/timetable/WeekQuotaFitModal';
import { TeacherScheduleView } from '../components/timetable/TeacherScheduleView';
import { RoomScheduleView } from '../components/timetable/RoomScheduleView';
import FirstRunChecklist from '../components/timetable/FirstRunChecklist';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import SearchInput from '../components/ui/SearchInput';
import type { DropdownItem } from '../components/ui/DropdownMenu';
import DayTabs from '../components/timetable/DayTabs';
import BalanceBar from '../components/timetable/BalanceBar';
import SectionTable from '../components/timetable/SectionTable';
import TimetableHeader from '../components/timetable/TimetableHeader';
import UnfilledSlotsPanel from '../components/timetable/UnfilledSlotsPanel';
import UnfilledSlotsModal from '../components/timetable/UnfilledSlotsModal';
import ViolationsPanel from '../components/timetable/ViolationsPanel';

type ViewMode = 'batches' | 'faculty' | 'rooms';

export default function Timetable() {
  const [currentDay, setCurrentDay] = useState<DayOfWeek>('Monday');
  const [viewMode, setViewMode] = useState<ViewMode>('batches');

  const [faculties, setFaculties] = useState<Faculty[]>(() => {
    storage.initialize();
    return storage.getFaculty();
  });
  const [batches, setBatches] = useState<Batch[]>(() => storage.getBatches());

  const [allocations, setAllocations] = useState<Allocation[]>(() => {
    const existing = storage.getTimetableForDay('Monday');
    return existing?.allocations || [];
  });

  const [currentStatus, setCurrentStatus] = useState<TimetableStatus>(() => {
    const existing = storage.getTimetableForDay('Monday');
    return existing?.status || 'Draft';
  });

  const [unfilledSlots, setUnfilledSlots] = useState<UnfilledSlot[]>(() => {
    const existing = storage.getTimetableForDay('Monday');
    return existing?.unfilledSlots || [];
  });

  const [warnings, setWarnings] = useState<ScheduleWarning[]>(() => {
    const existing = storage.getTimetableForDay('Monday');
    return existing?.warnings || [];
  });

  const [frozenViolations, setFrozenViolations] = useState<FrozenViolation[]>(() => {
    const existing = storage.getTimetableForDay('Monday');
    return existing?.frozenViolations || [];
  });

  const [hasGenerated, setHasGenerated] = useState<boolean>(() => {
    return !!storage.getTimetableForDay('Monday');
  });

  // M1: Seed state for deterministic and reproducible generation
  const [currentSeed, setCurrentSeed] = useState<number | undefined>(() => {
    const existing = storage.getTimetableForDay('Monday');
    return existing?.seed;
  });

  const [filterQuery, setFilterQuery] = useState('');
  const [activeSectionFilter, setActiveSectionFilter] = useState<string>('ALL');

  // Modals & Panels
  const [isValidationModalOpen, setIsValidationModalOpen] = useState(false);
  const [isCapacityModalOpen, setIsCapacityModalOpen] = useState(false);
  const [isUnfilledModalOpen, setIsUnfilledModalOpen] = useState(false);
  const [isUnfilledPanelExpanded, setIsUnfilledPanelExpanded] = useState(true);
  const [isReopenConfirmOpen, setIsReopenConfirmOpen] = useState(false);
  const [isQuotaReportModalOpen, setIsQuotaReportModalOpen] = useState(false);
  const [weekQuotaReport, setWeekQuotaReport] = useState<WeekQuotaFitReport | null>(null);

  // Settings & Week timetables cache
  const settings = useMemo(() => storage.getSettings(), []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const weekTimetables = useMemo(() => storage.getWeekTimetables(), [allocations, currentDay]);

  const pageRef = useRef<HTMLDivElement>(null);
  const exportViewRef = useRef<HTMLDivElement>(null);

  const persistDay = useCallback(
    (
      day: DayOfWeek,
      newAllocations: Allocation[],
      status: TimetableStatus = currentStatus,
      unfilled: UnfilledSlot[] = unfilledSlots,
      warns: ScheduleWarning[] = warnings,
      violations: FrozenViolation[] = frozenViolations,
      seedToSave: number | undefined = currentSeed,
      markGenerated: boolean = false
    ) => {
      storage.saveTimetableForDay(day, newAllocations, status, {
        unfilledSlots: unfilled,
        warnings: warns,
        frozenViolations: violations,
        markGenerated,
        seed: seedToSave,
      });
    },
    [currentStatus, unfilledSlots, warnings, frozenViolations, currentSeed]
  );

  // Extracted Undo / Redo history hook (C5)
  const {
    history,
    future,
    pushState,
    handleUndo,
    handleRedo,
    clearHistory,
  } = useTimetableHistory({
    currentDay,
    allocations,
    setAllocations,
    persistDay,
    currentStatus,
  });

  // Extracted Generation & Web Worker hook (C5)
  const {
    isGenerating,
    isGeneratingWeek,
    isSyncing,
    generationProgress,
    manualSeedInput,
    setManualSeedInput,
    handleGenerate,
    handleGenerateWeek,
    handleRegenerateBatch,
    handleSyncAbsences,
  } = useTimetableGeneration({
    currentDay,
    currentStatus,
    allocations,
    batches,
    faculties,
    settings,
    setAllocations,
    setBatches,
    setFaculties,
    setUnfilledSlots,
    setWarnings,
    setFrozenViolations,
    setCurrentSeed,
    setHasGenerated,
    setCurrentStatus,
    setWeekQuotaReport,
    setIsQuotaReportModalOpen,
    setIsReopenConfirmOpen,
    pushState,
    persistDay,
  });

  // Extracted Export Handlers hook (C5)
  const { isExporting, exportItems } = useTimetableExport({
    currentDay,
    batches,
    allocations,
    faculties,
    currentStatus,
    hasGenerated,
    exportViewRef,
    pageRef,
  });

  // Extracted Slot Editing hook (C5)
  const {
    editingSlot,
    setEditingSlot,
    handleCellClick,
    handleRegenerateSlotSuccess,
    handleSaveSlotOverride,
  } = useSlotEditing({
    currentDay,
    currentStatus,
    allocations,
    faculties,
    pushState,
    persistDay,
  });

  // Switch Day Tab
  const handleSelectDay = (day: DayOfWeek) => {
    setCurrentDay(day);
    setBatches(storage.getBatches());
    setFaculties(storage.getFaculty());
    const existing = storage.getTimetableForDay(day);
    const dayAllocations = existing?.allocations || [];
    setAllocations(dayAllocations);
    setCurrentStatus(existing?.status || 'Draft');
    setUnfilledSlots(existing?.unfilledSlots || []);
    setWarnings(existing?.warnings || []);
    setFrozenViolations(existing?.frozenViolations || []);
    setCurrentSeed(existing?.seed);
    setHasGenerated(!!existing);
    clearHistory();
  };

  const handleStatusChange = (newStatus: TimetableStatus) => {
    if (newStatus === 'Finalized') {
      setCurrentStatus('Finalized');
      persistDay(currentDay, allocations, 'Finalized');
      storage.setTimetableStatus(currentDay, 'Finalized');
    } else {
      setIsReopenConfirmOpen(true);
    }
  };

  const confirmReopenDay = () => {
    setCurrentStatus('Draft');
    persistDay(currentDay, allocations, 'Draft');
    storage.setTimetableStatus(currentDay, 'Draft', 'Reopened finalized timetable for editing');
    setIsReopenConfirmOpen(false);
  };

  // Slot freeze
  const toggleFreeze = (batchId: string, periodIndex: number) => {
    if (currentStatus === 'Finalized') return;
    const existing = allocations.find(a => a.batchId === batchId && a.periodIndex === periodIndex);
    if (!existing) return;

    const newFrozen = !existing.frozen;
    const updated = allocations.map(a =>
      a.batchId === batchId && a.periodIndex === periodIndex ? { ...a, frozen: newFrozen } : a
    );
    pushState(updated);
    persistDay(currentDay, updated);

    storage.logAuditAction('FREEZE_TOGGLE', {
      batchId,
      periodIndex,
      day: currentDay,
      reason: `${newFrozen ? 'Locked' : 'Unlocked'} slot (batch: ${batchId}, period: ${periodIndex + 1})`,
    });
  };

  // Full day validation audit report (N3)
  const dayValidationReport = useMemo(() => {
    return generateDayValidationReport(currentDay, allocations, batches, faculties, settings, currentDay);
  }, [currentDay, allocations, batches, faculties, settings]);

  // Curriculum capacity pre-check analysis (N2 & C2)
  const capacityAnalysis = useMemo(() => {
    const weekContext = storage.getWeekAllocationsExcluding(currentDay);
    return calculateDetailedCapacityAnalysis(batches, faculties, settings, weekContext);
  }, [batches, faculties, settings, currentDay]);

  // Jump to cell handler (N3)
  const handleJumpToCell = useCallback((batchId: string, periodIndex: number) => {
    if (viewMode !== 'batches') {
      setViewMode('batches');
    }
    setTimeout(() => {
      const desktopCell = document.getElementById(`cell-${batchId}-${periodIndex}`);
      const mobileCell = document.getElementById(`cell-mobile-${batchId}-${periodIndex}`);
      const target = desktopCell || mobileCell;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.add('ring-4', 'ring-accent', 'scale-105', 'transition-all');
        setTimeout(() => {
          target.classList.remove('ring-4', 'ring-accent', 'scale-105', 'transition-all');
        }, 2200);
      }
    }, 150);
  }, [viewMode]);

  const getFacultyName = useCallback(
    (id: string): string => {
      const f = faculties.find(fac => fac.id === id);
      return f ? f.name : id;
    },
    [faculties]
  );

  const checkIsFacultyAbsent = useCallback(
    (facultyId: string) => {
      const f = faculties.find(fac => fac.id === facultyId);
      if (!f) return false;
      return isFacultyAbsent(f, currentDay);
    },
    [faculties, currentDay]
  );

  const menuItems: DropdownItem[] = useMemo(
    () => [
      {
        id: 'generate-week',
        label: 'Generate Full Week (N9)',
        description: 'Plan quotas across all days together, preserving frozen slots',
        icon: <Sparkles className="w-4 h-4 text-accent" />,
        onClick: handleGenerateWeek,
        disabled: currentStatus === 'Finalized' || isGeneratingWeek,
      },
      {
        id: 'quota-report',
        label: 'Weekly Quota Report (N9)',
        description: 'View batch curriculum quota fit and deviations across the week',
        icon: <Layers className="w-4 h-4 text-primary" />,
        onClick: () => {
          const report = calculateWeekQuotaFit(batches, storage.getWeekTimetables());
          setWeekQuotaReport(report);
          setIsQuotaReportModalOpen(true);
        },
      },
      {
        id: 'validation-report',
        label: `Check timetable (${dayValidationReport.summary.totalIssues} issues)`,
        description: 'Verify teacher overlaps, daily limits, absences, and room clashes',
        icon: <FileCheck className="w-4 h-4 text-primary" />,
        onClick: () => setIsValidationModalOpen(true),
      },
      {
        id: 'capacity-precheck',
        label: `Capacity Pre-Check (${capacityAnalysis.shortageCount} shortages)`,
        description: 'Evaluate curriculum demand vs faculty limits and overloaded teachers',
        icon: <BarChart2 className="w-4 h-4 text-accent" />,
        onClick: () => setIsCapacityModalOpen(true),
      },
      {
        id: 'status',
        label: currentStatus === 'Finalized' ? 'Reopen as Draft' : 'Mark as Finalized',
        description:
          currentStatus === 'Finalized'
            ? 'Unlock schedule for editing and regeneration'
            : 'Lock timetable to safeguard official schedule',
        icon:
          currentStatus === 'Finalized' ? (
            <Unlock className="w-4 h-4 text-accent" />
          ) : (
            <Lock className="w-4 h-4 text-primary" />
          ),
        onClick: () => handleStatusChange(currentStatus === 'Finalized' ? 'Draft' : 'Finalized'),
      },
      ...exportItems,
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentDay, dayValidationReport.summary.totalIssues, capacityAnalysis.shortageCount, currentStatus, exportItems, isGeneratingWeek, batches]
  );

  const filteredBatches = useMemo(() => {
    return batches.filter(b => {
      if (activeSectionFilter !== 'ALL' && !b.building.includes(activeSectionFilter)) return false;
      if (filterQuery) {
        const q = filterQuery.toLowerCase();
        return (
          b.name.toLowerCase().includes(q) ||
          b.roomNumber.toLowerCase().includes(q) ||
          b.yearCategory.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [batches, activeSectionFilter, filterQuery]);

  const sectionedBatches = useMemo(() => groupBatchesBySection(filteredBatches), [filteredBatches]);

  // Quota & Balance logic extracted into custom hook (L5)
  const { quota, gapCount, absentFacultyCount } = useTimetableQuota(
    currentDay,
    allocations,
    faculties
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6" ref={pageRef}>
      {/* Extracted Header Component (C5 & C2) */}
      <TimetableHeader
        currentDay={currentDay}
        currentStatus={currentStatus}
        historyLength={history.length}
        futureLength={future.length}
        currentSeed={currentSeed}
        manualSeedInput={manualSeedInput}
        setManualSeedInput={setManualSeedInput}
        onUndo={handleUndo}
        onRedo={handleRedo}
        absentFacultyCount={absentFacultyCount}
        gapCount={gapCount}
        isSyncing={isSyncing}
        onSyncAbsences={handleSyncAbsences}
        onOpenValidationModal={() => setIsValidationModalOpen(true)}
        validationReport={dayValidationReport}
        isGenerating={isGenerating}
        onGenerate={handleGenerate}
        isGeneratingWeek={isGeneratingWeek}
        onGenerateWeek={handleGenerateWeek}
        menuItems={menuItems}
        isExporting={isExporting}
        onOpenReopenConfirm={() => setIsReopenConfirmOpen(true)}
        capacityAnalysis={capacityAnalysis}
        onOpenCapacityModal={() => setIsCapacityModalOpen(true)}
      />

      {/* Extracted Unfilled Slots & Schedule Warnings Panel (C5) */}
      <UnfilledSlotsPanel
        unfilledSlots={unfilledSlots}
        warnings={warnings}
        batches={batches}
        isExpanded={isUnfilledPanelExpanded}
        onToggleExpanded={() => setIsUnfilledPanelExpanded(!isUnfilledPanelExpanded)}
        onOpenUnfilledModal={() => setIsUnfilledModalOpen(true)}
        onCellClick={handleCellClick}
      />

      {/* Day Tabs */}
      <div className="no-export">
        <DayTabs
          currentDay={currentDay}
          onSelect={handleSelectDay}
          hasData={d => !!storage.getTimetableForDay(d)}
          weekStartDay={storage.getSettings().weekStartDay}
        />
      </div>

      {/* View Mode Switcher + Balance Bar */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 no-export">
        {/* View Mode Pills */}
        <div className="inline-flex flex-wrap sm:flex-nowrap rounded-md bg-surface-muted p-0.5 text-xs font-semibold select-none border border-border shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('batches')}
            className={`px-3 py-1.5 rounded whitespace-nowrap transition-colors cursor-pointer ${
              viewMode === 'batches'
                ? 'bg-surface text-primary shadow-2xs font-bold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Batch Matrix View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('faculty')}
            className={`px-3 py-1.5 rounded whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
              viewMode === 'faculty'
                ? 'bg-surface text-primary shadow-2xs font-bold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            <span>Faculty Schedule</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('rooms')}
            className={`px-3 py-1.5 rounded whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
              viewMode === 'rooms'
                ? 'bg-surface text-primary shadow-2xs font-bold'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Building className="w-3.5 h-3.5 shrink-0" />
            <span>Room Occupancy</span>
          </button>
        </div>

        {/* Quota Balance Bar */}
        <div className="w-full md:w-auto">
          <BalanceBar quota={quota} gapCount={gapCount} day={currentDay} />
        </div>
      </div>

      {/* Filter Toolbar (For Batches View) */}
      {viewMode === 'batches' && (
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 no-export">
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-muted font-medium">Campus:</span>
            <div className="inline-flex rounded-md bg-surface-muted p-0.5 text-xs font-medium select-none border border-border">
              <button
                type="button"
                onClick={() => setActiveSectionFilter('ALL')}
                className={`px-3 py-1 rounded transition-colors cursor-pointer ${
                  activeSectionFilter === 'ALL'
                    ? 'bg-surface text-primary font-bold shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                All Sections
              </button>
              <button
                type="button"
                onClick={() => setActiveSectionFilter('Building 1')}
                className={`px-3 py-1 rounded transition-colors cursor-pointer ${
                  activeSectionFilter === 'Building 1'
                    ? 'bg-surface text-primary font-bold shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Building 1
              </button>
              <button
                type="button"
                onClick={() => setActiveSectionFilter('Building 2')}
                className={`px-3 py-1 rounded transition-colors cursor-pointer ${
                  activeSectionFilter === 'Building 2'
                    ? 'bg-surface text-primary font-bold shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Building 2
              </button>
            </div>
          </div>

          <SearchInput
            value={filterQuery}
            onChange={setFilterQuery}
            placeholder="Search batches by name or room..."
            className="w-full sm:w-72"
          />
        </div>
      )}

      {/* View Mode: BATCH MATRIX */}
      {viewMode === 'batches' && (
        <div
          id={`timetable-panel-${currentDay.toLowerCase()}`}
          role="tabpanel"
          aria-labelledby={`timetable-tab-${currentDay.toLowerCase()}`}
        >
          {!hasGenerated && allocations.length === 0 ? (
            <FirstRunChecklist
              faculties={faculties}
              batches={batches}
              currentDay={currentDay}
              hasGenerated={hasGenerated}
              allocationsCount={allocations.length}
              isGenerating={isGenerating}
              generationProgress={generationProgress}
              onGenerate={handleGenerate}
            />
          ) : (
            <div className="space-y-6">
              {/* Summary panel for frozen violations (C2 & C5) */}
              <ViolationsPanel
                frozenViolations={frozenViolations}
                batches={batches}
                onCellClick={handleCellClick}
              />

              <div ref={exportViewRef} className="space-y-6">
                {SECTIONS.map(section => {
                  const sectionBatches = sectionedBatches[section.id];
                  if (!sectionBatches || sectionBatches.length === 0) return null;
                  return (
                    <div key={section.id} className="print-section-page space-y-2">
                      {/* Dedicated Print & Export Header per section (M9) */}
                      <div className="hidden print:flex items-center justify-between border-b-2 border-primary pb-2 text-xs">
                        <div>
                          <h2 className="text-base font-bold text-primary">
                            Timetable Pro · {section.label}
                          </h2>
                          <p className="text-[11px] text-ink-muted">
                            Academic Day: <strong>{currentDay}</strong> · Status: <strong>{currentStatus}</strong> · {sectionBatches.length} Batches
                          </p>
                        </div>
                        <div className="text-right text-[11px] text-ink-muted">
                          <div>Printed: {new Date().toLocaleDateString()}</div>
                          <div className="font-semibold text-ink">A4 Landscape</div>
                        </div>
                      </div>

                      <SectionTable
                        label={section.label}
                        batches={sectionBatches}
                        allocations={allocations}
                        unfilledSlots={unfilledSlots}
                        frozenViolations={frozenViolations}
                        getFacultyName={getFacultyName}
                        isFacultyAbsent={checkIsFacultyAbsent}
                        onToggleFreeze={toggleFreeze}
                        onCellClick={handleCellClick}
                        onRegenerateBatch={handleRegenerateBatch}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* View Mode: FACULTY SCHEDULE (N4) */}
      {viewMode === 'faculty' && (
        <TeacherScheduleView
          faculties={faculties}
          batches={batches}
          weekTimetables={weekTimetables}
          settings={settings}
        />
      )}

      {/* View Mode: ROOM OCCUPANCY (N4) */}
      {viewMode === 'rooms' && (
        <RoomScheduleView
          batches={batches}
          faculties={faculties}
          weekTimetables={weekTimetables}
          settings={settings}
        />
      )}

      {/* Manual Slot Override Dialog (Extracted into SlotEditModal - L5) */}
      {editingSlot && (
        <SlotEditModal
          editingSlot={editingSlot}
          faculties={faculties}
          batches={batches}
          allocations={allocations}
          currentDay={currentDay}
          currentStatus={currentStatus}
          onClose={() => setEditingSlot(null)}
          onSave={handleSaveSlotOverride}
          onRegenerateSlotSuccess={handleRegenerateSlotSuccess}
        />
      )}

      {/* Validation Report Modal (N3) */}
      <ValidationReportModal
        isOpen={isValidationModalOpen}
        onClose={() => setIsValidationModalOpen(false)}
        report={dayValidationReport}
        onJumpToCell={handleJumpToCell}
      />

      {/* Capacity Pre-Check Modal (N2 & C2) */}
      <CapacityPreCheckModal
        isOpen={isCapacityModalOpen}
        onClose={() => setIsCapacityModalOpen(false)}
        report={capacityAnalysis}
        onProceedGenerate={handleGenerate}
        dayName={currentDay}
      />

      {/* Extracted Unfilled Slots Modal (C5) */}
      <UnfilledSlotsModal
        isOpen={isUnfilledModalOpen}
        onClose={() => setIsUnfilledModalOpen(false)}
        unfilledSlots={unfilledSlots}
        batches={batches}
        onCellClick={handleCellClick}
      />

      {/* Reopen Finalized Day Confirmation Modal */}
      <ConfirmDialog
        isOpen={isReopenConfirmOpen}
        onClose={() => setIsReopenConfirmOpen(false)}
        onConfirm={confirmReopenDay}
        title="Reopen Finalized Timetable?"
        variant="warning"
        confirmText="Reopen for Editing"
        cancelText="Keep Finalized"
        message={
          <div className="space-y-3 text-xs text-ink">
            <p>
              Reopening the <strong>{currentDay}</strong> timetable will change its status to <strong>Draft</strong> and allow manual edits or regeneration of unfrozen slots.
            </p>
            <p className="text-ink-muted">
              Frozen slots will continue to be preserved. Are you sure you want to unlock this day?
            </p>
          </div>
        }
      />

      {/* Week Quota Fit Report Modal (N9) */}
      <WeekQuotaFitModal
        isOpen={isQuotaReportModalOpen}
        onClose={() => setIsQuotaReportModalOpen(false)}
        report={weekQuotaReport}
      />
    </div>
  );
}
