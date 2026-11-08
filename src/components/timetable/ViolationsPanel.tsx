import React from 'react';
import { ShieldAlert } from 'lucide-react';
import type { Batch, FrozenViolation } from '../../types';

interface ViolationsPanelProps {
  frozenViolations: FrozenViolation[];
  batches: Batch[];
  onCellClick: (batch: Batch, periodIndex: number) => void;
}

export const ViolationsPanel: React.FC<ViolationsPanelProps> = ({
  frozenViolations,
  batches,
  onCellClick,
}) => {
  if (frozenViolations.length === 0) return null;

  return (
    <div className="p-3.5 bg-burgundy-soft border border-burgundy/30 rounded-lg text-xs text-burgundy space-y-2 no-export shadow-2xs">
      <div className="flex items-center gap-2 font-bold text-sm">
        <ShieldAlert className="w-4 h-4 text-burgundy shrink-0" />
        <span>Locked Slot Conflicts Detected ({frozenViolations.length})</span>
      </div>
      <p className="text-[11px] text-ink-muted">
        The following pre-locked assignments conflict with instructor availability, daily workload limits, or overlapping sessions. Click to inspect or override.
      </p>
      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
        {frozenViolations.map((v, idx) => {
          const batch = batches.find(b => b.id === v.allocation.batchId);
          return (
            <div
              key={`frozen-violation-${idx}`}
              role="button"
              tabIndex={0}
              onClick={() => {
                if (batch) onCellClick(batch, v.allocation.periodIndex);
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (batch) onCellClick(batch, v.allocation.periodIndex);
                }
              }}
              className="p-2 bg-surface rounded border border-burgundy/20 hover:border-burgundy/50 transition-colors flex items-center justify-between gap-2 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent"
              title="Click to resolve this locked slot conflict"
            >
              <span className="font-semibold text-ink">
                {batch?.name || v.allocation.batchId} · Period {v.allocation.periodIndex + 1} ({v.allocation.subject})
              </span>
              <span className="text-[10px] font-bold text-burgundy">
                {v.reason}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
export default ViolationsPanel;

