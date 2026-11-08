import { useState } from 'react';
import type {
  Batch,
  Faculty,
  Allocation,
  DayOfWeek,
  TimetableStatus,
  SchedulerSettings,
  UnfilledSlot,
  ScheduleWarning,
  FrozenViolation,
  WeekQuotaFitReport,
} from '../types';
import { storage } from '../utils/storage';
import {
  runGenerateDay,
  runGenerateWeek,
  runPatchAbsences,
  type SchedulerProgress,
} from '../utils/schedulerClient';
import { regenerateBatchDay } from '../utils/scheduler';
import { useToast } from '../context/ToastContext';

interface UseTimetableGenerationProps {
  currentDay: DayOfWeek;
  currentStatus: TimetableStatus;
  allocations: Allocation[];
  batches: Batch[];
  faculties: Faculty[];
  settings: SchedulerSettings;
  setAllocations: (allocs: Allocation[]) => void;
  setBatches: (batches: Batch[]) => void;
  setFaculties: (faculties: Faculty[]) => void;
  setUnfilledSlots: (slots: UnfilledSlot[]) => void;
  setWarnings: (warns: ScheduleWarning[]) => void;
  setFrozenViolations: (violations: FrozenViolation[]) => void;
  setCurrentSeed: (seed: number | undefined) => void;
  setHasGenerated: (val: boolean) => void;
  setCurrentStatus: (status: TimetableStatus) => void;
  setWeekQuotaReport: (report: WeekQuotaFitReport | null) => void;
  setIsQuotaReportModalOpen: (open: boolean) => void;
  setIsReopenConfirmOpen: (open: boolean) => void;
  pushState: (newAllocations: Allocation[]) => void;
  persistDay: (
    day: DayOfWeek,
    newAllocations: Allocation[],
    status?: TimetableStatus,
    unfilled?: UnfilledSlot[],
    warns?: ScheduleWarning[],
    violations?: FrozenViolation[],
    seedToSave?: number | undefined,
    markGenerated?: boolean
  ) => void;
}

export function useTimetableGeneration({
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
}: UseTimetableGenerationProps) {
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingWeek, setIsGeneratingWeek] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<SchedulerProgress | null>(null);
  const [manualSeedInput, setManualSeedInput] = useState<string>('');

  // Generate timetable with Web Worker & fallback (Phase 2, M1 & L1)
  const handleGenerate = async () => {
    if (currentStatus === 'Finalized') {
      setIsReopenConfirmOpen(true);
      return;
    }

    setIsGenerating(true);
    setGenerationProgress({ progress: 10, stage: 'Preparing scheduler parameters...' });

    try {
      const freshFaculties = storage.getFaculty();
      const freshBatches = storage.getBatches();
      setFaculties(freshFaculties);
      setBatches(freshBatches);

      const parsedSeed = manualSeedInput.trim() ? parseInt(manualSeedInput.trim(), 10) : undefined;
      const seedToUse = !isNaN(parsedSeed as number) ? parsedSeed : undefined;

      const weekContext = storage.getWeekAllocationsExcluding(currentDay);
      const result = await runGenerateDay(
        freshBatches,
        freshFaculties,
        allocations,
        weekContext,
        {
          seed: seedToUse,
          dayOfWeek: currentDay,
          dateKey: currentDay,
          settings,
        },
        prog => setGenerationProgress(prog)
      );

      pushState(result.allocations);
      setUnfilledSlots(result.unfilled);
      setWarnings(result.warnings);
      setFrozenViolations(result.frozenViolations || []);
      setCurrentSeed(result.seed);
      setHasGenerated(true);
      setCurrentStatus('Draft');
      persistDay(
        currentDay,
        result.allocations,
        'Draft',
        result.unfilled,
        result.warnings,
        result.frozenViolations || [],
        result.seed,
        true
      );

      if (result.unfilled.length > 0) {
        toast.warning(`Generated ${result.allocations.length} allocations with ${result.unfilled.length} unfilled slot(s).`);
      } else {
        toast.success(`Generated ${result.allocations.length} allocations clash-free.`);
      }
    } catch (err) {
      console.error('Generation failed:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to generate timetable.');
    } finally {
      setIsGenerating(false);
      setGenerationProgress(null);
    }
  };

  // Generate entire week order-independently via Web Worker (N9 & L1)
  const handleGenerateWeek = async () => {
    setIsGeneratingWeek(true);
    setGenerationProgress({ progress: 10, stage: 'Initializing 6-day week generation...' });

    try {
      const freshFaculties = storage.getFaculty();
      const freshBatches = storage.getBatches();
      setFaculties(freshFaculties);
      setBatches(freshBatches);

      const parsedSeed = manualSeedInput.trim() ? parseInt(manualSeedInput.trim(), 10) : undefined;
      const seedToUse = !isNaN(parsedSeed as number) ? parsedSeed : undefined;

      const existingWeek = storage.getWeekTimetables();
      const result = await runGenerateWeek(
        freshBatches,
        freshFaculties,
        existingWeek,
        settings,
        { seed: seedToUse },
        prog => setGenerationProgress(prog)
      );

      storage.setWeekTimetables(result.weekTimetables);

      // Update current day display
      const currentDayTT = result.weekTimetables[currentDay];
      if (currentDayTT) {
        pushState(currentDayTT.allocations);
        setAllocations(currentDayTT.allocations);
        setUnfilledSlots(currentDayTT.unfilledSlots || []);
        setWarnings(currentDayTT.warnings || []);
        setFrozenViolations(currentDayTT.frozenViolations || []);
        setCurrentSeed(currentDayTT.seed);
        setHasGenerated(true);
        setCurrentStatus('Draft');
      }

      setWeekQuotaReport(result.quotaReport);
      setIsQuotaReportModalOpen(true);
      toast.success(`Generated full 6-day timetable across ${freshBatches.length} batches.`);
    } catch (err) {
      console.error('Week generation failed:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to generate weekly timetable.');
    } finally {
      setIsGeneratingWeek(false);
      setGenerationProgress(null);
    }
  };

  // Regenerate one batch's day (N8)
  const handleRegenerateBatch = (batchId: string) => {
    if (currentStatus === 'Finalized') return;
    const result = regenerateBatchDay(batchId, allocations, batches, faculties, settings, {
      dayOfWeek: currentDay,
      dateKey: currentDay,
    });
    if (result.success) {
      pushState(result.allocations);
      persistDay(currentDay, result.allocations);
      const batchName = batches.find(b => b.id === batchId)?.name || batchId;
      toast.success(`Regenerated schedule for batch ${batchName}.`);
    } else {
      toast.error(result.reason || 'Could not regenerate batch.');
    }
  };

  // Sync Absences via Web Worker (Phase 3, H4/M3 & L1)
  const handleSyncAbsences = async () => {
    if (currentStatus === 'Finalized') return;
    setIsSyncing(true);
    try {
      const freshFaculties = storage.getFaculty();
      setFaculties(freshFaculties);

      const result = await runPatchAbsences(
        allocations,
        batches,
        freshFaculties,
        {
          dateKey: currentDay,
          dayOfWeek: currentDay,
          settings,
        }
      );
      pushState(result.updatedAllocations);
      persistDay(currentDay, result.updatedAllocations);
      toast.success(`Absence sync complete: ${result.patchedCount} slot(s) covered.`);
    } catch (err) {
      console.error('Absence patch failed:', err);
      toast.error('Failed to sync absences.');
    } finally {
      setIsSyncing(false);
    }
  };

  return {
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
  };
}

