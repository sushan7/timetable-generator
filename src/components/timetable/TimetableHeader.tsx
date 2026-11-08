import React from 'react';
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
  return (
    <div className="space-y-3 no-export">
      {/* Top Header */}
      <PageHeader
        icon={<Calendar className="w-5 h-5 text-primary" />}
        title="Timetable Studio"
        subtitle={`Generate, validate, and manage academic period assignments for ${currentDay}`}
        actions={
          <div className="flex items-center gap-2 flex-wrap no-export">
            {/* Status indicator badge */}
            <Badge
              tone={currentStatus === 'Finalized' ? 'burgundy' : 'neutral'}
              className="px-2.5 py-1 text-xs font-bold flex items-center gap-1.5 shadow-2xs"
            >
              {currentStatus === 'Finalized' ? <Lock className="w-3 h-3" /> : null}
              <span>{currentStatus}</span>
            </Badge>

            {/* Undo / Redo */}
            <div className="flex items-center rounded border border-border bg-surface">
              <button
                type="button"
                onClick={onUndo}
                disabled={historyLength === 0 || currentStatus === 'Finalized'}
                className="p-1.5 text-ink-muted hover:text-primary disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <div className="h-4 w-px bg-border" />
              <button
                type="button"
                onClick={onRedo}
                disabled={futureLength === 0 || currentStatus === 'Finalized'}
                className="p-1.5 text-ink-muted hover:text-primary disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                title="Redo (Ctrl+Y)"
                aria-label="Redo"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            {/* Advanced Seed Input (M1) */}
            <div
              className="flex items-center gap-1.5 no-export"
              title="Optional seed for deterministic, reproducible generation"
            >
              <label htmlFor="timetable-seed-input" className="sr-only">
                Random Seed
              </label>
              <input
                id="timetable-seed-input"
                type="number"
                placeholder="Seed (opt)"
                value={manualSeedInput}
                onChange={e => setManualSeedInput(e.target.value)}
                className="w-24 px-2 py-1.5 text-xs bg-surface border border-border rounded-md text-ink focus:outline-none focus:border-accent"
                title="Enter custom PRNG seed for reproducible results"
              />
              {currentSeed !== undefined && (
                <span
                  className="text-[10px] text-ink-muted font-mono px-1.5 py-0.5 bg-surface-muted rounded border border-border"
                  title="Last seed used for this timetable"
                >
                  #{currentSeed}
                </span>
              )}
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
