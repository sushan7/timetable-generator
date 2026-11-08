import React, { useState, useRef, useEffect } from 'react';
import {
  Calendar,
  Play,
  RefreshCw,
  Lock,
  Unlock,
  Undo2,
  Redo2,
  Sparkles,
  FileCheck,
  Download,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  DayOfWeek,
  TimetableStatus,
  DetailedCapacityAnalysis,
  DayValidationReport,
} from '../../types';
import PageHeader from '../ui/PageHeader';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import DropdownMenu, { type DropdownItem } from '../ui/DropdownMenu';

interface TimetableHeaderProps {
  currentDay: DayOfWeek;
  currentStatus: TimetableStatus;
  historyLength: number;
  futureLength: number;
  currentSeed?: number;
  manualSeedInput: string;
  setManualSeedInput: (val: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  absentFacultyCount: number;
  gapCount: number;
  isSyncing: boolean;
  onSyncAbsences: () => void;
  onOpenValidationModal: () => void;
  validationReport: DayValidationReport;
  isGenerating: boolean;
  onGenerate: () => void;
  isGeneratingWeek: boolean;
  onGenerateWeek: () => void;
  menuItems: DropdownItem[];
  isExporting: boolean;
  onOpenReopenConfirm: () => void;
  capacityAnalysis: DetailedCapacityAnalysis;
  onOpenCapacityModal: () => void;
}

export const TimetableHeader: React.FC<TimetableHeaderProps> = ({
  currentDay,
  currentStatus,
  historyLength,
  futureLength,
  currentSeed,
  manualSeedInput,
  setManualSeedInput,
  onUndo,
  onRedo,
  absentFacultyCount,
  gapCount,
  isSyncing,
  onSyncAbsences,
  onOpenValidationModal,
  validationReport,
  isGenerating,
  onGenerate,
  isGeneratingWeek,
  onGenerateWeek,
  menuItems,
  isExporting,
  onOpenReopenConfirm,
  capacityAnalysis,
  onOpenCapacityModal,
}) => {
  const [isSeedPopoverOpen, setIsSeedPopoverOpen] = useState(false);
  const seedPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSeedPopoverOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (seedPopoverRef.current && !seedPopoverRef.current.contains(e.target as Node)) {
        setIsSeedPopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSeedPopoverOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSeedPopoverOpen]);

  return (
    <div className="space-y-3 no-export">
      {/* Top Header */}
      <PageHeader
        icon={<Calendar className="w-5 h-5 text-primary" />}
        title="Timetable Studio"
        subtitle={`Generate, validate, and manage academic period assignments for ${currentDay}`}
        actions={
          <div className="flex items-center gap-2 flex-wrap no-export">
            {/* Status, Undo/Redo, and Seed Group */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Status indicator badge */}
              <Badge
                tone={currentStatus === 'Finalized' ? 'burgundy' : 'neutral'}
                className="px-2.5 py-1 text-xs font-bold flex items-center gap-1.5 shadow-2xs"
              >
                {currentStatus === 'Finalized' ? <Lock className="w-3 h-3" /> : null}
                <span>{currentStatus}</span>
              </Badge>

              {/* Undo / Redo compact icon group */}
              <div className="flex items-center rounded border border-border bg-surface shadow-2xs">
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={historyLength === 0 || currentStatus === 'Finalized'}
                  className="p-1.5 text-ink-muted hover:text-primary disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <div className="h-3.5 w-px bg-border" />
                <button
                  type="button"
                  onClick={onRedo}
                  disabled={futureLength === 0 || currentStatus === 'Finalized'}
                  className="p-1.5 text-ink-muted hover:text-primary disabled:opacity-30 disabled:pointer-events-none cursor-pointer transition-colors"
                  title="Redo (Ctrl+Y)"
                  aria-label="Redo"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Advanced Seed Popover & #seed badge */}
              <div className="relative inline-block" ref={seedPopoverRef}>
                <button
                  type="button"
                  onClick={() => setIsSeedPopoverOpen(!isSeedPopoverOpen)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-mono bg-surface hover:bg-surface-muted text-ink-muted hover:text-ink rounded border border-border transition-colors cursor-pointer shadow-2xs"
                  title="Configure deterministic PRNG seed"
                  aria-expanded={isSeedPopoverOpen}
                  aria-haspopup="true"
                >
                  <SlidersHorizontal className="w-3 h-3 text-ink-muted shrink-0" />
                  <span>{currentSeed !== undefined ? `#${currentSeed}` : 'Seed'}</span>
                </button>

                {isSeedPopoverOpen && (
                  <div className="absolute left-0 xl:left-auto xl:right-0 top-full mt-1.5 w-64 p-3 bg-surface border border-border rounded-lg shadow-lg z-50 animate-in fade-in zoom-in-95 duration-100">
                    <div className="flex items-center justify-between pb-2 mb-2 border-b border-border">
                      <span className="text-xs font-bold text-ink flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-accent" />
                        Deterministic Seed
                      </span>
                      {manualSeedInput && (
                        <button
                          type="button"
                          onClick={() => setManualSeedInput('')}
                          className="text-[10px] text-ink-muted hover:text-burgundy underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <label htmlFor="timetable-seed-input" className="block text-[11px] text-ink-muted mb-1 font-medium">
                      PRNG Seed (Optional)
                    </label>
                    <input
                      id="timetable-seed-input"
                      type="number"
                      placeholder="e.g. 42"
                      value={manualSeedInput}
                      onChange={e => setManualSeedInput(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-canvas border border-border rounded-md text-ink focus:outline-none focus:border-accent"
                      autoFocus
                    />
                    <p className="text-[10px] text-ink-muted mt-2 leading-relaxed">
                      Setting a fixed seed guarantees identical generation results across runs.
                      {currentSeed !== undefined && ` Last active seed was #${currentSeed}.`}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Secondary Action: Patch Absences */}
            {absentFacultyCount > 0 && (
              <Button
                variant="secondary"
                icon={<RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />}
                loading={isSyncing}
                onClick={onSyncAbsences}
                disabled={currentStatus === 'Finalized'}
              >
                Patch Absences ({gapCount > 0 ? `${gapCount} Gaps` : `${absentFacultyCount} Absent`})
              </Button>
            )}

            {/* Secondary Action: Check timetable (N3) */}
            <Button
              variant="secondary"
              icon={<FileCheck className="w-4 h-4" />}
              onClick={onOpenValidationModal}
              title="Inspect conflicts, overlaps, daily limit violations, absent teachers, room clashes, and unfilled slots"
            >
              Check timetable
              {validationReport.summary.totalIssues > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-burgundy-soft text-burgundy rounded-full text-[10px] font-bold border border-burgundy/20">
                  {validationReport.summary.totalIssues}
                </span>
              )}
            </Button>

            {/* Primary Action: Generate Day */}
            <Button
              variant="primary"
              icon={<Play className="w-4 h-4" />}
              loading={isGenerating}
              onClick={onGenerate}
              disabled={currentStatus === 'Finalized'}
            >
              Generate {currentDay}
            </Button>

            {/* Global Action: Generate Week (N9) */}
            <Button
              variant="secondary"
              icon={<Sparkles className="w-4 h-4 text-accent" />}
              loading={isGeneratingWeek}
              onClick={onGenerateWeek}
              disabled={currentStatus === 'Finalized'}
              title="Plan and generate 6-day week schedules together, preserving locked slots and reporting quota fit (N9)"
            >
              Generate Week
            </Button>

            {/* Menu Action: Grouped Export, Status, Audit (Requirement U2) */}
            <DropdownMenu
              label="Actions"
              icon={<Download className="w-4 h-4" />}
              items={menuItems}
              align="right"
              disabled={isExporting}
            />
          </div>
        }
      />

      {/* Finalized Warning Banner */}
      {currentStatus === 'Finalized' && (
        <div className="p-3 bg-burgundy-soft border border-burgundy/20 rounded-md flex items-center justify-between gap-3 text-xs text-ink no-export">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-burgundy" />
            <span>
              <strong>Timetable is Finalized:</strong> Editing and automatic regeneration are locked to safeguard this official schedule.
            </span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={<Unlock className="w-3.5 h-3.5" />}
            onClick={onOpenReopenConfirm}
          >
            Reopen Day
          </Button>
        </div>
      )}

      {/* C2: Capacity Saturation Warning Banner (Before Generate) */}
      {capacityAnalysis.hasAtRiskOrImpossible && (
        <div className="p-3.5 bg-cognac-soft border border-cognac/40 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-cognac shadow-2xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-cognac shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold">Capacity Saturation Warning:</strong>{' '}
              {[...capacityAnalysis.impossibleSubjects, ...capacityAnalysis.atRiskSubjects]
                .map(
                  s =>
                    `${s.subject}: demand ${s.requiredWeeklyPeriods}, capacity ${s.availableWeeklyPeriods}, ${s.utilizationPercentage}% (${s.riskLevel === 'impossible' ? 'Impossible' : 'At risk'})`
                )
                .join(' · ')}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenCapacityModal}
            className="text-xs font-bold text-ink underline hover:text-accent shrink-0 cursor-pointer text-left sm:text-right"
          >
            Review Capacity Details →
          </button>
        </div>
      )}
    </div>
  );
};
export default TimetableHeader;

