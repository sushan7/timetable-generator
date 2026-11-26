import React, { useState, useMemo } from 'react';
import {
  FileSpreadsheet,
  FileText,
  ImageIcon,
  Printer,
} from 'lucide-react';
import type {
  Batch,
  Faculty,
  Allocation,
  DayOfWeek,
  TimetableStatus,
} from '../types';
import type { DropdownItem } from '../components/ui/DropdownMenu';
import { useToast } from '../context/ToastContext';

interface UseTimetableExportProps {
  currentDay: DayOfWeek;
  batches: Batch[];
  allocations: Allocation[];
  faculties: Faculty[];
  currentStatus: TimetableStatus;
  hasGenerated: boolean;
  exportViewRef: React.RefObject<HTMLDivElement | null>;
  pageRef: React.RefObject<HTMLDivElement | null>;
}

export function useTimetableExport({
  currentDay,
  batches,
  allocations,
  faculties,
  currentStatus,
  hasGenerated,
  exportViewRef,
  pageRef,
}: UseTimetableExportProps) {
  const { toast } = useToast();
  const [isExporting, setIsExporting] = useState(false);

  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const { exportTimetableToExcel } = await import('../utils/export');
      await exportTimetableToExcel(currentDay, batches, allocations, faculties, currentStatus);
      toast.success('Timetable exported to Excel (.xlsx) successfully.');
    } catch (e) {
      console.error(e);
      toast.error('Failed to generate Excel export.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPng = async () => {
    const target = exportViewRef.current || pageRef.current;
    if (!target) return;
    setIsExporting(true);
    try {
      const { exportTimetableToPng } = await import('../utils/export');
      await exportTimetableToPng(target, currentDay);
      toast.success('Timetable exported to PNG image successfully.');
    } catch (e) {
      console.error(e);
      toast.error('Failed to generate PNG export.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPdf = async () => {
    setIsExporting(true);
    try {
      const { exportTimetableToPdf } = await import('../utils/export');
      await exportTimetableToPdf(currentDay, batches, allocations, faculties, currentStatus);
      toast.success('Timetable exported to PDF document successfully.');
    } catch (e) {
      console.error(e);
      toast.error('Failed to generate PDF export.');
    } finally {
      setIsExporting(false);
    }
  };

  const exportItems: DropdownItem[] = useMemo(
    () => [
      {
        id: 'excel',
        label: 'Export to Excel (.xlsx)',
        description: 'Multi-sheet workbook (Summary + individual section sheets)',
        icon: <FileSpreadsheet className="w-4 h-4 text-primary" />,
        onClick: handleExportExcel,
        disabled: isExporting || !hasGenerated,
      },
      {
        id: 'png',
        label: 'Download Image (PNG)',
        description: 'High-resolution snapshot of clean schedule grid',
        icon: <ImageIcon className="w-4 h-4 text-accent" />,
        onClick: handleExportPng,
        disabled: isExporting || !hasGenerated,
      },
      {
        id: 'pdf',
        label: 'Export Document (PDF)',
        description: 'Real vector text with proper section pagination',
        icon: <FileText className="w-4 h-4 text-primary" />,
        onClick: handleExportPdf,
        disabled: isExporting || !hasGenerated,
      },
      {
        id: 'print',
        label: 'Print Timetable (A4 Landscape)',
        description: 'Printable formatted pages with section headers',
        icon: <Printer className="w-4 h-4 text-ink" />,
        onClick: () => window.print(),
        disabled: !hasGenerated,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isExporting, hasGenerated, currentDay, batches, allocations, faculties, currentStatus]
  );

  return {
    isExporting,
    handleExportExcel,
    handleExportPng,
    handleExportPdf,
    exportItems,
  };
}
