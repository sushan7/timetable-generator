import React from 'react';
import type { Batch, UnfilledSlot } from '../../types';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

interface UnfilledSlotsModalProps {
  isOpen: boolean;
  onClose: () => void;
  unfilledSlots: UnfilledSlot[];
  batches: Batch[];
  onCellClick: (batch: Batch, periodIndex: number) => void;
}

export const UnfilledSlotsModal: React.FC<UnfilledSlotsModalProps> = ({
  isOpen,
  onClose,
  unfilledSlots,
  batches,
  onCellClick,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Unfilled Period Slots"
      subtitle="Slots that could not be scheduled due to qualified instructor unavailability"
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-ink-muted leading-relaxed">
          The scheduler respects strict daily workload caps and avoids teacher double-booking. The following slots remain unassigned:
        </p>
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {unfilledSlots.map((u, i) => {
            const batch = batches.find(b => b.id === u.batchId);
            return (
              <div
                key={i}
                role="button"
                tabIndex={0}
                onClick={() => {
                  onClose();
                  if (batch) onCellClick(batch, u.periodIndex);
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onClose();
                    if (batch) onCellClick(batch, u.periodIndex);
                  }
                }}
                className="p-3 bg-cognac-soft hover:bg-cognac-soft/80 rounded border border-cognac/40 hover:border-cognac text-xs text-ink space-y-1.5 cursor-pointer transition-colors shadow-2xs group outline-none focus-visible:ring-2 focus-visible:ring-accent"
                title="Click to open and manually assign this cell"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">
                    {u.batchName} · Period {u.periodIndex + 1}
                  </span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-surface text-cognac border border-cognac/30">
                    Unfilled: {u.reason}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-cognac">
                  <span>
                    Required: <strong>{u.requiredSubject || 'Any'}</strong>
                  </span>
                  <span className="text-[10px] text-cognac font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                    Click to assign →
                  </span>
                </div>
                {u.candidateIssue && (
                  <p className="text-[10px] text-ink-muted italic">{u.candidateIssue}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};
export default UnfilledSlotsModal;

