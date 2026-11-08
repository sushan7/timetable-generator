import React from 'react';
import { AlertTriangle, ChevronDown, ChevronUp } from 'lucide-react';
import type { Batch, UnfilledSlot, ScheduleWarning } from '../../types';

interface UnfilledSlotsPanelProps {
  unfilledSlots: UnfilledSlot[];
  warnings: ScheduleWarning[];
  batches: Batch[];
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onOpenUnfilledModal: () => void;
  onCellClick: (batch: Batch, periodIndex: number) => void;
}

export const UnfilledSlotsPanel: React.FC<UnfilledSlotsPanelProps> = ({
  unfilledSlots,
  warnings,
  batches,
  isExpanded,
  onToggleExpanded,
  onOpenUnfilledModal,
  onCellClick,
}) => {
  if (unfilledSlots.length === 0 && warnings.length === 0) return null;

  return (
    <div className="bg-surface-muted border border-border rounded-lg p-4 space-y-3 no-export shadow-2xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 bg-cognac-soft text-cognac rounded border border-cognac/40">
            <AlertTriangle className="w-4 h-4 shrink-0" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-ink leading-tight">
              Unfilled Slots & Schedule Warnings
            </h3>
            <p className="text-[11px] text-ink-muted">
              Click any slot or warning below to immediately jump to and edit that cell.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {unfilledSlots.length > 0 && (
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-cognac-soft text-cognac border border-cognac/30">
              {unfilledSlots.length} Unfilled
            </span>
          )}
          {warnings.length > 0 && (
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-burgundy-soft text-burgundy border border-burgundy/20">
              {warnings.length} Warning{warnings.length !== 1 ? 's' : ''}
            </span>
          )}
          <button
            type="button"
            onClick={onToggleExpanded}
            className="p-1 text-ink-muted hover:text-ink hover:bg-surface rounded border border-transparent hover:border-border transition-colors cursor-pointer"
            title={isExpanded ? 'Collapse panel' : 'Expand panel'}
            aria-label={isExpanded ? 'Collapse panel' : 'Expand panel'}
          >
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
          {/* Left Column: Unfilled Slots */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-cognac">
              <span>Unfilled Slots ({unfilledSlots.length})</span>
              {unfilledSlots.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenUnfilledModal}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  View Full Modal
                </button>
              )}
            </div>

            {unfilledSlots.length === 0 ? (
              <p className="text-xs text-ink-muted italic py-2">
                No unfilled slots. All scheduled periods are assigned!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {unfilledSlots.map((u, i) => {
                  const batch = batches.find(b => b.id === u.batchId);
                  const period = batch?.periods?.[u.periodIndex];
                  return (
                    <div
                      key={`unfilled-${u.batchId}-${u.periodIndex}-${i}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        if (batch) onCellClick(batch, u.periodIndex);
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (batch) onCellClick(batch, u.periodIndex);
                        }
                      }}
                      className="p-2.5 bg-cognac-soft hover:bg-cognac-soft/80 border border-cognac/40 hover:border-cognac rounded text-xs cursor-pointer transition-colors shadow-2xs group flex flex-col gap-1 outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      title="Click to open and manually assign this cell"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-ink truncate">
                          {u.batchName} · Period {u.periodIndex + 1}
                          {period?.startTime ? ` (${period.startTime} - ${period.endTime})` : ''}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-surface text-cognac border border-cognac/30 shrink-0">
                          Unfilled: {u.reason}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-cognac">
                        <span className="truncate">
                          Required: <strong>{u.requiredSubject || 'Any'}</strong>
                          {u.candidateIssue ? ` — ${u.candidateIssue}` : ''}
                        </span>
                        <span className="shrink-0 text-[10px] font-medium text-cognac opacity-0 group-hover:opacity-100 transition-opacity">
                          Edit slot →
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Schedule Warnings */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-burgundy">
              Schedule Warnings ({warnings.length})
            </div>

            {warnings.length === 0 ? (
              <p className="text-xs text-ink-muted italic py-2">
                No soft-rule warnings. All distribution preferences satisfied!
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {warnings.map((w, i) => {
                  const batch = w.batchId ? batches.find(b => b.id === w.batchId) : undefined;
                  const hasCell = Boolean(batch && typeof w.periodIndex === 'number');
                  return (
                    <div
                      key={`warning-${w.batchId || ''}-${w.periodIndex || 0}-${i}`}
                      role={hasCell ? 'button' : undefined}
                      tabIndex={hasCell ? 0 : undefined}
                      onClick={() => {
                        if (batch && typeof w.periodIndex === 'number') {
                          onCellClick(batch, w.periodIndex);
                        }
                      }}
                      onKeyDown={e => {
                        if (hasCell && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          if (batch && typeof w.periodIndex === 'number') {
                            onCellClick(batch, w.periodIndex);
                          }
                        }
                      }}
                      className={`p-2.5 bg-surface border border-border rounded text-xs transition-colors shadow-2xs group flex flex-col gap-1 ${
                        hasCell
                          ? 'cursor-pointer hover:border-primary hover:bg-surface-muted/50 outline-none focus-visible:ring-2 focus-visible:ring-accent'
                          : ''
                      }`}
                      title={hasCell ? 'Click to inspect slot' : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink truncate">
                          {batch ? `${batch.name} · P${(w.periodIndex || 0) + 1}` : w.type}
                        </span>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-burgundy-soft text-burgundy border border-burgundy/20 shrink-0">
                          {w.type.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-ink-muted">
                        <span className="truncate">{w.message}</span>
                        {hasCell && (
                          <span className="shrink-0 text-[10px] font-medium text-primary opacity-0 group-hover:opacity-100 transition-opacity">
                            Inspect →
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
export default UnfilledSlotsPanel;

