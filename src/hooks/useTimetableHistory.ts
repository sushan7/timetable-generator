import { useState, useCallback, useEffect } from 'react';
import type { Allocation, DayOfWeek, TimetableStatus } from '../types';

interface UseTimetableHistoryProps {
  currentDay: DayOfWeek;
  allocations: Allocation[];
  setAllocations: (allocs: Allocation[]) => void;
  persistDay: (day: DayOfWeek, allocs: Allocation[]) => void;
  currentStatus: TimetableStatus;
}

export function useTimetableHistory({
  currentDay,
  allocations,
  setAllocations,
  persistDay,
  currentStatus,
}: UseTimetableHistoryProps) {
  const [history, setHistory] = useState<Allocation[][]>([]);
  const [future, setFuture] = useState<Allocation[][]>([]);

  // Helper to push history: capped at the last 20 states per day (N7)
  const pushState = useCallback(
    (newAllocations: Allocation[]) => {
      setHistory(prev => [...prev.slice(-19), allocations]);
      setFuture([]);
      setAllocations(newAllocations);
    },
    [allocations, setAllocations]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || currentStatus === 'Finalized') return;
    const previous = history[history.length - 1];
    setFuture(prev => [allocations, ...prev]);
    setHistory(prev => prev.slice(0, prev.length - 1));
    setAllocations(previous);
    persistDay(currentDay, previous);
  }, [history, currentStatus, allocations, currentDay, persistDay, setAllocations]);

  const handleRedo = useCallback(() => {
    if (future.length === 0 || currentStatus === 'Finalized') return;
    const next = future[0];
    setHistory(prev => [...prev.slice(-19), allocations]);
    setFuture(prev => prev.slice(1));
    setAllocations(next);
    persistDay(currentDay, next);
  }, [future, currentStatus, allocations, currentDay, persistDay, setAllocations]);

  const clearHistory = useCallback(() => {
    setHistory([]);
    setFuture([]);
  }, []);

  // Keyboard shortcuts for Undo (Ctrl/Cmd+Z) and Redo (Ctrl+Y / Ctrl/Cmd+Shift+Z) (N7)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            handleRedo();
          } else {
            handleUndo();
          }
        } else if (e.key.toLowerCase() === 'y') {
          e.preventDefault();
          handleRedo();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  return {
    history,
    future,
    pushState,
    handleUndo,
    handleRedo,
    clearHistory,
  };
}

