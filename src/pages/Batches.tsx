import { useState, useRef, Fragment, useMemo } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  ChevronDown,
  ChevronRight,
  Upload,
  AlertCircle,
  Building2,
  CheckCircle2,
  Layers,
  Clock,
  BookOpen,
  Save,
  AlertTriangle,
  Scale,
  HelpCircle,
} from 'lucide-react';
import type { Batch, PeriodTiming, BatchSubject } from '../types';
import { storage } from '../utils/storage';
import {
  parseTimeMinutesStrict,
  normalizeTimeToHHmm,
  checkTimetableOverlaps,
  checkBatchRoomClashes,
  type TimetableOverlapConflict,
} from '../utils/validation';
import { inferSubjectCategory, getDefaultSubjectWeights, DEFAULT_SUBJECTS } from '../utils/seedData';
import { calculateWeeklyQuotas, normalizeSubj } from '../utils/scheduler';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import SearchInput from '../components/ui/SearchInput';
import { useToast } from '../context/ToastContext';

const BUILDINGS = ['Building 1', 'Building 2'];

const DEFAULT_PERIODS: PeriodTiming[] = [
  { startTime: '08:30', endTime: '10:00' },
  { startTime: '10:15', endTime: '11:45' },
  { startTime: '12:00', endTime: '13:30' },
  { startTime: '14:15', endTime: '15:45' },
  { startTime: '', endTime: '' },
  { startTime: '', endTime: '' },
];

// Standard default subjects (A1: 2-2-2-2-1-1)
const DEFAULT_BATCH_SUBJECTS: BatchSubject[] = DEFAULT_SUBJECTS;

export default function Batches() {
  const { toast } = useToast();
  const [batches, setBatches] = useState<Batch[]>(() => {
    storage.initialize();
    return storage.getBatches();
  });
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Edit / Add modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBatchId, setEditingBatchId] = useState<string | null>(null);
  const [modalBuilding, setModalBuilding] = useState('Building 1');
  const [modalYearCategory, setModalYearCategory] = useState('First PU');
  const [modalName, setModalName] = useState('');
  const [modalRoomNumber, setModalRoomNumber] = useState('');
  const [modalPeriods, setModalPeriods] = useState<PeriodTiming[]>(DEFAULT_PERIODS);
  const [modalSubjects, setModalSubjects] = useState<BatchSubject[]>(DEFAULT_BATCH_SUBJECTS);
  const [newSubjName, setNewSubjName] = useState('');
  const [newSubjCount, setNewSubjCount] = useState(1);

  // Delete confirmation modal state
  const [batchToDelete, setBatchToDelete] = useState<Batch | null>(null);

  // Standard Weights Modal State (A2)
  const [isStandardWeightsModalOpen, setIsStandardWeightsModalOpen] = useState(false);
  const [standardWeightsPreview, setStandardWeightsPreview] = useState<ReturnType<typeof storage.previewStandardWeights> | null>(null);

  const handleOpenStandardWeightsModal = () => {
    const preview = storage.previewStandardWeights();
    setStandardWeightsPreview(preview);
    setIsStandardWeightsModalOpen(true);
  };

  const handleConfirmApplyStandardWeights = () => {
    const res = storage.applyStandardWeightsToAllBatches();
    setBatches(storage.getBatches());
    setIsStandardWeightsModalOpen(false);
    if (res.batchesChanged > 0) {
      toast.success(
        `Applied standard weights to ${res.batchesChanged} batches (${res.subjectsChanged} subjects updated).`
      );
    } else {
      toast.info('All batches already have standard weights applied.');
    }
  };

  // Timing Overlap Report State (H6)
  const [timingOverlapReport, setTimingOverlapReport] = useState<TimetableOverlapConflict[] | null>(null);

  // Room Clash Warnings State (N5)
  const roomClashWarnings = useMemo(() => {
    if (!modalRoomNumber.trim() || !modalBuilding) return [];
    const tempBatch: Batch = {
      id: editingBatchId || 'temp_batch_id',
      building: modalBuilding,
      yearCategory: modalYearCategory,
      name: modalName,
      roomNumber: modalRoomNumber.trim(),
      periods: modalPeriods,
      subjects: modalSubjects,
    };
    return checkBatchRoomClashes(tempBatch, batches);
  }, [modalRoomNumber, modalBuilding, modalPeriods, modalSubjects, modalYearCategory, modalName, editingBatchId, batches]);

  const saveToStorage = (updatedBatches: Batch[]) => {
    storage.setBatches(updatedBatches);
    setBatches(updatedBatches);
  };

  const getPeriodInlineError = (
    p: PeriodTiming,
    index: number,
    allPeriods: PeriodTiming[]
  ): string | null => {
    if (!p.startTime && !p.endTime) return null;
    if (p.startTime && !p.endTime) return 'Missing end time';
    if (!p.startTime && p.endTime) return 'Missing start time';

    const start = parseTimeMinutesStrict(p.startTime);
    const end = parseTimeMinutesStrict(p.endTime);

    if (start === null) return `Invalid start: "${p.startTime}"`;
    if (end === null) return `Invalid end: "${p.endTime}"`;
    if (start >= end) return 'Start must be before end';

    for (let prevIdx = index - 1; prevIdx >= 0; prevIdx--) {
      const prev = allPeriods[prevIdx];
      if (prev && prev.startTime && prev.endTime) {
        const prevEnd = parseTimeMinutesStrict(prev.endTime);
        if (prevEnd !== null && start < prevEnd) {
          return `Starts before P${prevIdx + 1} ends (${prev.endTime})`;
        }
        break;
      }
    }
    return null;
  };

  const validatePeriods = (timings: PeriodTiming[]): string | null => {
    const active = timings.filter(p => p.startTime && p.endTime);
    if (active.length === 0) {
      return 'At least one period timing with both start and end time must be configured.';
    }

    for (let i = 0; i < timings.length; i++) {
      const p = timings[i];
      if ((p.startTime && !p.endTime) || (!p.startTime && p.endTime)) {
        return `Period ${i + 1} must specify both start and end times, or leave both empty.`;
      }
      if (p.startTime && p.endTime) {
        const start = parseTimeMinutesStrict(p.startTime);
        const end = parseTimeMinutesStrict(p.endTime);
        if (start === null || end === null) {
          return `Period ${i + 1} has an invalid time format. Use HH:MM in 24-hour clock.`;
        }
        if (start >= end) {
          return `Period ${i + 1} start time (${p.startTime}) must be strictly before end time (${p.endTime}).`;
        }
      }
    }

    // Check chronological order between non-empty periods
    let lastEnd = -1;
    for (let i = 0; i < timings.length; i++) {
      const p = timings[i];
      if (p.startTime && p.endTime) {
        const start = parseTimeMinutesStrict(p.startTime)!;
        const end = parseTimeMinutesStrict(p.endTime)!;
        if (start < lastEnd) {
          return `Period ${i + 1} starts before the previous period finishes. Timings must be sequential.`;
        }
        lastEnd = end;
      }
    }
    return null;
  };

  const handleOpenAddModal = () => {
    setEditingBatchId(null);
    setModalBuilding(selectedBuilding !== 'ALL' ? selectedBuilding : 'Building 1');
    setModalYearCategory('First PU');
    setModalName('');
    setModalRoomNumber('');
    setModalPeriods(DEFAULT_PERIODS.map(p => ({ ...p })));
    setModalSubjects(DEFAULT_BATCH_SUBJECTS.map(s => ({ ...s })));
    setError(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (batch: Batch) => {
    setEditingBatchId(batch.id);
    setModalBuilding(batch.building);
    setModalYearCategory(batch.yearCategory);
    setModalName(batch.name);
    setModalRoomNumber(batch.roomNumber);

    // Clone periods, padding to 6
    const padded = batch.periods.map(p => ({ ...p }));
    while (padded.length < 6) {
      padded.push({ startTime: '', endTime: '' });
    }
    setModalPeriods(padded);

    // Clone subjects
    const subjects = (batch.subjects && batch.subjects.length > 0 ? batch.subjects : DEFAULT_BATCH_SUBJECTS).map(s => ({
      ...s,
      category: s.category || inferSubjectCategory(s.subject),
    }));
    setModalSubjects(subjects);

    setError(null);
    setIsModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = modalName.trim();
    if (!trimmedName) {
      setError('Please provide a descriptive batch name.');
      return;
    }

    const periodError = validatePeriods(modalPeriods);
    if (periodError) {
      setError(periodError);
      return;
    }

    if (modalSubjects.length === 0) {
      setError('At least one subject must be assigned to this batch.');
      return;
    }

    const normalizedPeriods = modalPeriods.map(p => ({
      startTime: p.startTime ? (normalizeTimeToHHmm(p.startTime) || p.startTime) : '',
      endTime: p.endTime ? (normalizeTimeToHHmm(p.endTime) || p.endTime) : '',
    }));
    const paddedPeriods = [...normalizedPeriods];
    while (paddedPeriods.length < 6) {
      paddedPeriods.push({ startTime: '', endTime: '' });
    }

    if (editingBatchId) {
      // Check if period timings changed (H6)
      const oldBatch = batches.find(b => b.id === editingBatchId);
      const timingsChanged =
        oldBatch &&
        (oldBatch.periods.length !== paddedPeriods.length ||
          oldBatch.periods.some(
            (p, idx) =>
              p.startTime !== paddedPeriods[idx]?.startTime || p.endTime !== paddedPeriods[idx]?.endTime
          ));

      // Update existing
      const updated = batches.map(b => {
        if (b.id !== editingBatchId) return b;
        return {
          ...b,
          building: modalBuilding,
          yearCategory: modalYearCategory,
          name: trimmedName,
          roomNumber: modalRoomNumber.trim(),
          periods: paddedPeriods,
          subjects: modalSubjects,
        };
      });
      saveToStorage(updated);

      if (timingsChanged) {
        // Re-validate stored allocations across all stored days for teacher overlaps (H6)
        const overlaps = checkTimetableOverlaps(
          storage.getWeekTimetables(),
          updated,
          storage.getFaculty()
        );
        if (overlaps.length > 0) {
          setTimingOverlapReport(overlaps);
          setSuccessMsg(
            `Batch "${trimmedName}" updated. WARNING: Timing modification caused ${overlaps.length} teacher schedule clash(es).`
          );
        } else {
          setSuccessMsg(
            `Batch "${trimmedName}" updated. Timetable allocations re-validated: 0 teacher overlaps.`
          );
        }
      } else {
        setSuccessMsg(
          roomClashWarnings.length > 0
            ? `Batch "${trimmedName}" updated. (Warning: Room ${modalRoomNumber.trim()} in ${modalBuilding} has overlapping period timings with ${Array.from(new Set(roomClashWarnings.map(w => w.otherBatchName))).join(', ')}).`
            : `Batch "${trimmedName}" updated successfully.`
        );
      }
    } else {
      // Create new
      const newBatch: Batch = {
        id: `batch_${crypto.randomUUID()}`,
        building: modalBuilding,
        yearCategory: modalYearCategory,
        name: trimmedName,
        roomNumber: modalRoomNumber.trim(),
        periods: paddedPeriods,
        subjects: modalSubjects,
      };
      saveToStorage([...batches, newBatch]);
      const msg = roomClashWarnings.length > 0
        ? `Batch "${trimmedName}" created. (Warning: Room ${modalRoomNumber.trim()} in ${modalBuilding} has overlapping period timings with ${Array.from(new Set(roomClashWarnings.map(w => w.otherBatchName))).join(', ')}).`
        : `Batch "${trimmedName}" created successfully.`;
      setSuccessMsg(msg);
      toast.success(`Batch "${trimmedName}" saved successfully.`);
    }

    setIsModalOpen(false);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  const handleConfirmDelete = () => {
    if (!batchToDelete) return;
    const deletedId = batchToDelete.id;
    const deletedName = batchToDelete.name;

    // Use cascading deleteBatch from storage to clean faculty locks and allocations
    storage.deleteBatch(deletedId);
    setBatches(storage.getBatches());
    setBatchToDelete(null);
    setSuccessMsg(`Batch "${deletedName}" and related references safely removed.`);
    toast.success(`Batch "${deletedName}" safely removed.`);
    setTimeout(() => setSuccessMsg(null), 3500);
  };

  // Subject helper inside modal
  const handleAddSubjectToModal = () => {
    const trimmed = newSubjName.trim();
    if (!trimmed) return;
    if (modalSubjects.some(s => s.subject.toLowerCase() === trimmed.toLowerCase())) {
      setError(`Subject "${trimmed}" is already present.`);
      return;
    }
    const category = inferSubjectCategory(trimmed);
    const count = Math.min(5, Math.max(0.5, Math.round(newSubjCount * 100) / 100));
    setModalSubjects([...modalSubjects, { subject: trimmed, count, category }]);
    setNewSubjName('');
    setNewSubjCount(2);
    setError(null);
  };

  const handleRemoveSubjectFromModal = (subjIndex: number) => {
    setModalSubjects(modalSubjects.filter((_, idx) => idx !== subjIndex));
  };

  const handleSubjectWeightChange = (subjIndex: number, newCount: number) => {
    setModalSubjects(
      modalSubjects.map((s, idx) => (idx === subjIndex ? { ...s, count: Math.min(5, Math.max(0.5, Math.round(newCount * 100) / 100)) } : s))
    );
  };

  const handleResetModalSubjectsToStandard = () => {
    const standardized = getDefaultSubjectWeights(modalSubjects);
    setModalSubjects(standardized);
    toast.info('Standardized subject weights for this batch.');
  };

  // Import handler using ExcelJS or JSON
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const fileName = file.name.toLowerCase();
      const importedBatches: Batch[] = [];

      if (fileName.endsWith('.json')) {
        const text = await file.text();
        const json = JSON.parse(text);
        const list = Array.isArray(json) ? json : json.batches;
        if (!Array.isArray(list)) {
          throw new Error('JSON file must contain an array of batches or a "batches" array.');
        }

        for (const item of list) {
          if (!item.name) continue;
          const periods: PeriodTiming[] = Array.isArray(item.periods) ? item.periods : DEFAULT_PERIODS;
          while (periods.length < 6) periods.push({ startTime: '', endTime: '' });

          importedBatches.push({
            id: item.id || `batch_${crypto.randomUUID()}`,
            building: item.building || 'Building 1',
            yearCategory: item.yearCategory || 'First PU',
            name: String(item.name).trim(),
            roomNumber: String(item.roomNumber || '-').trim(),
            periods,
            subjects: Array.isArray(item.subjects) && item.subjects.length > 0
              ? (() => {
                  const hasMissingWeight = item.subjects.some((s: BatchSubject) => !s.count || s.count <= 0);
                  if (hasMissingWeight) {
                    const defaultWeights = getDefaultSubjectWeights(item.subjects);
                    return item.subjects.map((s: BatchSubject, idx: number) => ({
                      subject: s.subject,
                      count: s.count && s.count > 0 ? s.count : defaultWeights[idx].count,
                      category: s.category || defaultWeights[idx].category,
                    }));
                  }
                  return item.subjects.map((s: BatchSubject) => ({
                    subject: s.subject,
                    count: typeof s.count === 'number' && s.count > 0 ? s.count : 2,
                    category: s.category || inferSubjectCategory(s.subject),
                  }));
                })()
              : DEFAULT_BATCH_SUBJECTS,
          });
        }
      } else {
        // ExcelJS import
        const ExcelJS = await import('exceljs');
        const buffer = await file.arrayBuffer();
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(buffer);
        const worksheet = workbook.worksheets[0];

        if (!worksheet) {
          throw new Error('Workbook contains no sheets.');
        }

        const headerRow = worksheet.getRow(1);
        const headers: string[] = [];
        headerRow.eachCell((cell, colNumber) => {
          headers[colNumber] = String(cell.value || '').trim();
        });

        worksheet.eachRow((row, rowNumber) => {
          if (rowNumber === 1) return; // skip header

          const rowData: Record<string, string> = {};
          row.eachCell((cell, colNumber) => {
            const h = headers[colNumber];
            if (h) rowData[h] = String(cell.text || cell.value || '').trim();
          });

          const name = rowData['Batch Name'] || rowData['Name'] || rowData['Batch'];
          if (!name) return;

          const periods: PeriodTiming[] = [];
          for (let pIdx = 1; pIdx <= 6; pIdx++) {
            const raw = rowData[`Period ${pIdx}`] || rowData[`P${pIdx}`] || '';
            if (!raw) {
              periods.push({ startTime: '', endTime: '' });
              continue;
            }
            const parts = raw.split(/[-–—]/);
            if (parts.length === 2) {
              periods.push({
                startTime: parts[0].trim(),
                endTime: parts[1].trim(),
              });
            } else {
              periods.push({ startTime: '', endTime: '' });
            }
          }

          importedBatches.push({
            id: `batch_${crypto.randomUUID()}`,
            building: rowData['Building'] || 'Building 1',
            yearCategory: rowData['Year / Category'] || rowData['Category'] || 'First PU',
            name,
            roomNumber: rowData['Room No.'] || rowData['Room'] || '-',
            periods,
            subjects: DEFAULT_BATCH_SUBJECTS,
          });
        });
      }

      if (importedBatches.length === 0) {
        throw new Error('No valid batch rows found in file.');
      }

      // Merge avoiding duplicate names
      const existingNames = new Set(batches.map(b => b.name.toLowerCase()));
      const toAdd = importedBatches.filter(b => !existingNames.has(b.name.toLowerCase()));

      saveToStorage([...batches, ...toAdd]);
      const msg = `Imported ${toAdd.length} new batch(es)${importedBatches.length > toAdd.length ? ` (${importedBatches.length - toAdd.length} duplicate names skipped)` : ''}.`;
      setSuccessMsg(msg);
      toast.success(msg);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Error importing batches file.';
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    batches.forEach(b => {
      if (b.yearCategory) set.add(b.yearCategory);
    });
    return Array.from(set).sort();
  }, [batches]);

  const filteredBatches = useMemo(() => {
    return batches.filter(b => {
      if (selectedBuilding !== 'ALL' && b.building !== selectedBuilding) return false;
      if (selectedCategory !== 'ALL' && b.yearCategory !== selectedCategory) return false;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        return (
          b.name.toLowerCase().includes(q) ||
          b.roomNumber.toLowerCase().includes(q) ||
          b.yearCategory.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [batches, selectedBuilding, selectedCategory, searchQuery]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <PageHeader
        icon={<Building2 className="w-5 h-5 text-primary" />}
        title="Batches & Classrooms"
        subtitle={`${batches.length} academic sections, classroom allocations, and period schedules`}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="file"
              accept=".xlsx,.xls,.json,.csv"
              className="hidden"
              ref={fileInputRef}
              onChange={handleImport}
            />
            <Button
              variant="outline"
              icon={<Scale className="w-4 h-4" />}
              onClick={handleOpenStandardWeightsModal}
              title="Apply standard weights (2-2-2-2-1-1) across all saved batches"
            >
              Apply standard weights to all batches
            </Button>
            <Button
              variant="secondary"
              icon={<Upload className="w-4 h-4" />}
              loading={isImporting}
              onClick={() => fileInputRef.current?.click()}
            >
              Import Data
            </Button>
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={handleOpenAddModal}
            >
              Add New Batch
            </Button>
          </div>
        }
      />

      {error && (
        <div className="p-3.5 bg-burgundy-soft text-burgundy border border-burgundy/20 rounded-md flex items-start gap-2.5 text-sm font-medium">
          <AlertCircle className="w-4 h-4 shrink-0 text-burgundy mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 bg-surface-muted text-ink border border-accent/40 rounded-md flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-accent" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Building & Category Filter Tabs + Search */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Building Pills */}
          <div className="inline-flex rounded-md bg-surface-muted p-0.5 text-xs font-medium select-none border border-border">
            <button
              type="button"
              onClick={() => setSelectedBuilding('ALL')}
              className={`px-3 py-1.5 rounded transition-colors ${
                selectedBuilding === 'ALL'
                  ? 'bg-surface text-primary shadow-xs font-semibold'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              All Buildings ({batches.length})
            </button>
            {BUILDINGS.map(b => (
              <button
                key={b}
                type="button"
                onClick={() => setSelectedBuilding(b)}
                className={`px-3 py-1.5 rounded transition-colors ${
                  selectedBuilding === b
                    ? 'bg-surface text-primary shadow-xs font-semibold'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {b} ({batches.filter(item => item.building === b).length})
              </button>
            ))}
          </div>

          {/* Category Dropdown Filter */}
          <select
            value={selectedCategory}
            onChange={e => setSelectedCategory(e.target.value)}
            className="text-xs px-2.5 py-1.5 rounded border border-border bg-surface text-ink font-medium outline-none focus:border-accent"
          >
            <option value="ALL">All Categories</option>
            {categories.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search batches by name, room, or category..."
          className="w-full md:w-80"
        />
      </div>

      <Card padding={false} className="overflow-hidden border border-border shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-muted border-b border-border text-xs text-ink-muted font-semibold uppercase tracking-wider">
                <th className="p-3.5 w-12 text-center"></th>
                <th className="p-3.5">Batch Name</th>
                <th className="p-3.5">Building</th>
                <th className="p-3.5">Academic Track</th>
                <th className="p-3.5">Room</th>
                <th className="p-3.5">Schedule</th>
                <th className="p-3.5">Curriculum</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-sm">
              {filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center">
                    <Layers className="w-8 h-8 text-ink-muted mx-auto mb-2" />
                    <p className="font-semibold text-ink text-sm">No batches found</p>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Try adjusting the building or category filters or clearing the search.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredBatches.map(batch => {
                  const activePeriodCount = batch.periods.filter(p => p.startTime && p.endTime).length;
                  const isExpanded = expandedId === batch.id;
                  const subjectCount = (batch.subjects || []).length;

                  return (
                    <Fragment key={batch.id}>
                      <tr
                        className={`hover:bg-surface-muted/50 transition-colors ${
                          isExpanded ? 'bg-surface-muted/70' : ''
                        }`}
                      >
                        <td className="p-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : batch.id)}
                            className="p-1.5 rounded text-ink-muted hover:text-primary hover:bg-surface-muted transition-colors"
                            aria-label={isExpanded ? 'Collapse timings' : 'Expand timings'}
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-primary" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="p-3.5 font-bold text-ink">{batch.name}</td>
                        <td className="p-3.5 text-ink-muted text-xs font-medium">{batch.building}</td>
                        <td className="p-3.5">
                          <Badge tone="neutral">{batch.yearCategory}</Badge>
                        </td>
                        <td className="p-3.5 font-semibold text-ink">
                          <span className="px-2 py-0.5 bg-surface-muted rounded text-xs border border-border">
                            Room {batch.roomNumber || '-'}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className="text-xs font-medium text-ink">
                            {activePeriodCount} period{activePeriodCount !== 1 ? 's' : ''}/day
                          </span>
                        </td>
                        <td className="p-3.5">
                          {(() => {
                            const targets = calculateWeeklyQuotas(batch, 6);
                            const subjList = batch.subjects && batch.subjects.length > 0 ? batch.subjects : DEFAULT_BATCH_SUBJECTS;
                            return (
                              <div
                                className="text-xs text-ink cursor-help"
                                title={`Relative weekly weights (x2 gets twice the periods of x1):\n${subjList.map(s => `${s.subject} x${s.count}`).join(', ')}\n\nTarget/week: ${Object.entries(targets).map(([subj, t]) => `${subj} ${t}`).join(', ')}`}
                              >
                                <span className="font-semibold text-ink">{subjectCount} subjects</span>
                                <span className="text-[11px] text-ink-muted block mt-0.5 truncate max-w-[200px]">
                                  {subjList.map(s => `${s.subject.slice(0, 4)} x${s.count}`).join(' · ')}
                                </span>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleOpenEditModal(batch)}
                            title="Edit Batch"
                          >
                            <Edit2 className="w-4 h-4 text-ink-muted hover:text-primary" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setBatchToDelete(batch)}
                            className="hover:text-burgundy hover:bg-burgundy-soft"
                            title="Delete Batch"
                          >
                            <Trash2 className="w-4 h-4 text-burgundy/80 hover:text-burgundy" />
                          </Button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-canvas">
                          <td
                            colSpan={8}
                            className="p-4 sm:p-5 border-l-4 border-l-primary border-t border-b border-border bg-canvas"
                          >
                            <div className="space-y-4">
                              {/* Timings */}
                              <div>
                                <div className="flex items-center gap-1.5 mb-2.5 text-xs font-bold text-ink uppercase tracking-wide">
                                  <Clock className="w-3.5 h-3.5 text-accent" />
                                  <span>Period Timings for {batch.name}</span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                                  {batch.periods.map((p, i) => (
                                    <div
                                      key={i}
                                      className={`p-2.5 rounded border text-center transition-all ${
                                        p.startTime && p.endTime
                                          ? 'bg-surface border-border shadow-2xs'
                                          : 'bg-surface-muted/50 border-dashed border-border text-ink-muted'
                                      }`}
                                    >
                                      <div className="text-[11px] font-semibold text-primary mb-0.5">
                                        Period {i + 1}
                                      </div>
                                      <div className="text-xs font-medium text-ink">
                                        {p.startTime && p.endTime ? `${p.startTime} - ${p.endTime}` : 'No slot'}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>

                              {/* Subjects Curriculum (A3) */}
                              <div>
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2.5">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-ink uppercase tracking-wide">
                                    <BookOpen className="w-3.5 h-3.5 text-primary" />
                                    <span>Curriculum & Weights</span>
                                  </div>
                                  <span className="text-[11px] text-ink-muted inline-flex items-center gap-1" title="A weight of x2 receives twice the teaching slots of x1 over the 6-day cycle">
                                    <HelpCircle className="w-3.5 h-3.5 text-accent" />
                                    <span>Relative weekly weight: x2 gets twice the periods of x1</span>
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  {(() => {
                                    const subjList = batch.subjects && batch.subjects.length > 0 ? batch.subjects : DEFAULT_BATCH_SUBJECTS;
                                    const targets = calculateWeeklyQuotas(batch, 6);
                                    return subjList.map((s, idx) => {
                                      const target = targets[normalizeSubj(s.subject)] ?? 0;
                                      return (
                                        <span
                                          key={idx}
                                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-surface border border-border text-xs text-ink shadow-2xs"
                                          title={`Relative weekly weight: x${s.count} gets ${s.count === 2 ? 'twice the periods of x1' : `${s.count}x relative share`}. Resulting weekly target: ${target} periods.`}
                                        >
                                          <span className="font-semibold">{s.subject}</span>
                                          <span className="font-bold text-accent">x{s.count}</span>
                                          <Badge tone={s.category === 'Core' ? 'burgundy' : s.category === 'Language' ? 'gold' : 'neutral'} className="text-[10px] py-0 px-1">
                                            {s.category || 'Core'}
                                          </Badge>
                                          <span className="text-[11px] text-ink-muted bg-surface-muted px-1.5 py-0.2 rounded border border-border">
                                            {target}/wk
                                          </span>
                                        </span>
                                      );
                                    });
                                  })()}
                                </div>
                                <div className="mt-2 text-xs text-ink-muted bg-surface-muted/60 p-2 rounded border border-border/60 flex items-center justify-between flex-wrap gap-2">
                                  <span className="font-medium text-ink">
                                    <strong>Target/week:</strong>{' '}
                                    {(() => {
                                      const targets = calculateWeeklyQuotas(batch, 6);
                                      return Object.entries(targets)
                                        .map(([subj, t]) => `${subj} ${t}`)
                                        .join(', ');
                                    })()}
                                  </span>
                                  <span className="text-[11px] text-ink-muted">
                                    Total {batch.periods.filter(p => p.startTime && p.endTime).length * 6} periods/week
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add / Edit Batch Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingBatchId ? 'Edit Batch Configuration' : 'Create New Academic Batch'}
        subtitle="Manage batch profile, classroom assignment, period timings, and subject weights"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" icon={<Save className="w-4 h-4" />} onClick={handleSaveModal}>
              {editingBatchId ? 'Save Changes' : 'Create Batch'}
            </Button>
          </div>
        }
      >
        <form onSubmit={handleSaveModal} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label htmlFor="batch-building" className="text-xs font-semibold text-ink">Campus Building</label>
              <select
                id="batch-building"
                value={modalBuilding}
                onChange={e => setModalBuilding(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-md text-sm bg-surface focus:border-accent outline-none text-ink"
              >
                {BUILDINGS.map(b => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="batch-track" className="text-xs font-semibold text-ink">Academic Track / Category</label>
              <input
                id="batch-track"
                list="years-list"
                value={modalYearCategory}
                onChange={e => setModalYearCategory(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-md text-sm bg-surface focus:border-accent outline-none text-ink"
                required
                placeholder="e.g. First PU"
              />
              <datalist id="years-list">
                <option value="First PU" />
                <option value="Second PU" />
                <option value="Second PU (AIIMS)" />
                <option value="NLT" />
              </datalist>
            </div>

            <div className="space-y-1">
              <label htmlFor="batch-name" className="text-xs font-semibold text-ink">Batch Name</label>
              <input
                id="batch-name"
                value={modalName}
                onChange={e => setModalName(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-md text-sm bg-surface focus:border-accent outline-none text-ink"
                required
                placeholder="e.g. Lakshya 10"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="batch-room" className="text-xs font-semibold text-ink">Room Number</label>
              <input
                id="batch-room"
                value={modalRoomNumber}
                onChange={e => setModalRoomNumber(e.target.value)}
                className="w-full px-3 py-2 border border-border rounded-md text-sm bg-surface focus:border-accent outline-none text-ink"
                required
                placeholder="e.g. 204(A)"
              />
            </div>
          </div>

          {/* Room Schedule Clash Warning (N5) */}
          {roomClashWarnings.length > 0 && (
            <div className="p-3 bg-cognac-soft border border-cognac/30 rounded-md text-xs text-cognac space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Room Schedule Overlap Warning</span>
              </div>
              <p className="text-ink">
                Room {modalRoomNumber} in {modalBuilding} has overlapping period timings with{' '}
                <strong>{Array.from(new Set(roomClashWarnings.map(w => w.otherBatchName))).join(', ')}</strong>.
              </p>
            </div>
          )}

          {/* Period Timings */}
          <div className="border-t border-border pt-4 space-y-2.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold text-ink uppercase tracking-wide">
                Daily Period Timings (24-Hour Clock HH:MM)
              </label>
              <span className="text-[11px] text-ink-muted">Leave empty for unused periods</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {modalPeriods.map((period, i) => {
                const inlineError = getPeriodInlineError(period, i, modalPeriods);
                return (
                  <div
                    key={i}
                    className={`p-2.5 rounded border space-y-1 text-center transition-colors ${
                      inlineError
                        ? 'bg-burgundy-soft border-burgundy/20'
                        : 'bg-surface-muted/70 border-border'
                    }`}
                  >
                    <div className="text-[11px] font-semibold text-primary">Period {i + 1}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="text"
                        placeholder="HH:mm"
                        value={period.startTime}
                        aria-label={`Period ${i + 1} start time`}
                        onChange={e => {
                          const newP = [...modalPeriods];
                          newP[i] = { ...newP[i], startTime: e.target.value };
                          setModalPeriods(newP);
                        }}
                        className={`w-full text-xs p-1.5 border rounded bg-surface text-center outline-none text-ink ${
                          inlineError ? 'border-burgundy focus:border-burgundy' : 'border-border focus:border-accent'
                        }`}
                        title="Start Time"
                      />
                      <input
                        type="text"
                        placeholder="HH:mm"
                        value={period.endTime}
                        aria-label={`Period ${i + 1} end time`}
                        onChange={e => {
                          const newP = [...modalPeriods];
                          newP[i] = { ...newP[i], endTime: e.target.value };
                          setModalPeriods(newP);
                        }}
                        className={`w-full text-xs p-1.5 border rounded bg-surface text-center outline-none text-ink ${
                          inlineError ? 'border-burgundy focus:border-burgundy' : 'border-border focus:border-accent'
                        }`}
                        title="End Time"
                      />
                    </div>
                    {inlineError && (
                      <p className="text-[10px] text-burgundy font-semibold leading-tight mt-0.5">
                        {inlineError}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Curriculum Subjects */}
          <div className="border-t border-border pt-4 space-y-3">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-ink uppercase tracking-wide">
                  Assigned Subjects & Relative Weights
                </label>
                <button
                  type="button"
                  onClick={handleResetModalSubjectsToStandard}
                  className="text-[11px] text-accent hover:underline font-semibold"
                  title="Reset to standard weights: Core = 2, Language group = 2 (split equally), Other = 2"
                >
                  Standardize weights
                </button>
              </div>
              <span className="text-[11px] text-ink-muted">Weights 0.5 – 5.0 (decimals allowed)</span>
            </div>

            <div className="space-y-2">
              {modalSubjects.map((s, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 p-2 rounded bg-surface border border-border"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-ink">{s.subject}</span>
                    <Badge tone={s.category === 'Core' ? 'burgundy' : s.category === 'Language' ? 'gold' : 'neutral'}>
                      {s.category || 'Core'}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3">
                    <label htmlFor={`subject-weight-${idx}`} className="text-xs text-ink-muted flex items-center gap-1.5 cursor-pointer">
                      <span>Weight:</span>
                      <input
                        id={`subject-weight-${idx}`}
                        type="number"
                        min={0.5}
                        max={5}
                        step={0.1}
                        value={s.count}
                        onChange={e => {
                          const val = parseFloat(e.target.value);
                          handleSubjectWeightChange(idx, isNaN(val) ? 0.5 : val);
                        }}
                        className="w-16 px-2 py-1 text-xs border border-border rounded bg-surface-muted text-center font-bold text-ink focus:border-accent outline-none"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleRemoveSubjectFromModal(idx)}
                      className="text-burgundy/70 hover:text-burgundy p-1 rounded"
                      title="Remove Subject"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Add Subject Row */}
            <div className="flex items-center gap-2 pt-1">
              <input
                type="text"
                placeholder="Subject name (e.g. Statistics)"
                value={newSubjName}
                onChange={e => setNewSubjName(e.target.value)}
                className="flex-1 px-3 py-1.5 border border-border rounded text-xs bg-surface text-ink outline-none focus:border-accent"
              />
              <input
                type="number"
                min={0.5}
                max={5}
                step={0.1}
                placeholder="Wt"
                value={newSubjCount}
                onChange={e => {
                  const val = parseFloat(e.target.value);
                  setNewSubjCount(isNaN(val) ? 2 : val);
                }}
                className="w-16 px-2 py-1.5 border border-border rounded text-xs bg-surface text-ink text-center outline-none focus:border-accent"
              />
              <Button size="sm" variant="secondary" icon={<Plus className="w-3.5 h-3.5" />} onClick={handleAddSubjectToModal}>
                Add Subject
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Safe Batch Deletion Confirmation Modal */}
      <ConfirmDialog
        isOpen={!!batchToDelete}
        onClose={() => setBatchToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Confirm Safe Batch Deletion"
        variant="danger"
        confirmText="Permanently Delete Batch"
        message={
          batchToDelete ? (
            <div className="space-y-3">
              <div className="p-3 bg-burgundy-soft border border-burgundy/20 rounded-md flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-burgundy shrink-0 mt-0.5" />
                <div className="text-xs text-ink space-y-1">
                  <p className="font-semibold text-burgundy">
                    You are about to delete batch "{batchToDelete.name}" ({batchToDelete.building}, Room {batchToDelete.roomNumber}).
                  </p>
                  <p>
                    This action will remove all scheduled allocations for this batch across all weekly timetables and cleanly unlock any faculty members currently pinned to it.
                  </p>
                </div>
              </div>
              <p className="text-xs text-ink-muted">
                This operation cannot be reversed unless you have a full system backup export.
              </p>
            </div>
          ) : null
        }
      />

      {/* Timing Overlap Report Modal (H6) */}
      <Modal
        isOpen={Boolean(timingOverlapReport)}
        onClose={() => setTimingOverlapReport(null)}
        title="Teacher Schedule Overlaps Detected"
        subtitle="Batch timing modifications conflict with existing timetable allocations"
        maxWidth="lg"
        footer={
          <Button variant="secondary" onClick={() => setTimingOverlapReport(null)}>
            Dismiss Report
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="p-3 bg-burgundy-soft border border-burgundy/20 rounded text-xs text-burgundy flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Timing Modification Conflict Alert:</strong>
              <p className="mt-0.5 text-ink">
                The updated period timings conflict with scheduled teacher assignments on the following days. Please regenerate or manually adjust these slots on the Timetable page.
              </p>
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto border border-border rounded divide-y divide-border">
            {timingOverlapReport?.map((conflict, idx) => (
              <div key={idx} className="p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">{conflict.facultyName}</span>
                  <Badge tone="danger">{conflict.day}</Badge>
                </div>
                <div className="text-ink-muted">
                  <strong>{conflict.batch1Name}</strong> (P{conflict.period1 + 1}: {conflict.timing1}) overlaps with{' '}
                  <strong>{conflict.batch2Name}</strong> (P{conflict.period2 + 1}: {conflict.timing2})
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      {/* Standard Weights Preview & Apply Modal (A2) */}
      <Modal
        isOpen={isStandardWeightsModalOpen}
        onClose={() => setIsStandardWeightsModalOpen(false)}
        title="Apply Standard Weights to All Batches"
        subtitle="Standardize curriculum weights (Core = 2, Language group = 2 divided equally, Other = 2)"
        maxWidth="xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={() => setIsStandardWeightsModalOpen(false)}>
              Cancel
            </Button>
            {standardWeightsPreview && standardWeightsPreview.batchesChanged > 0 && (
              <Button
                variant="primary"
                icon={<Scale className="w-4 h-4" />}
                onClick={handleConfirmApplyStandardWeights}
              >
                Apply to {standardWeightsPreview.batchesChanged} Batch{standardWeightsPreview.batchesChanged !== 1 ? 'es' : ''}
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          <div className="p-3 bg-surface-muted rounded border border-border text-xs text-ink space-y-1">
            <p className="font-semibold text-primary">Standard Weighting Rule (A1):</p>
            <ul className="list-disc pl-4 space-y-0.5 text-ink-muted">
              <li>Each Core subject (Physics, Chemistry, Mathematics, Biology) gets relative weight <strong>2</strong>.</li>
              <li>The Language group as a whole counts as one share of <strong>2</strong>, divided equally among the batch's language subjects (e.g. English 1, K/H/S 1 for two languages; 2 for single language; 0.67 for three).</li>
              <li>"Other" subjects (e.g. Computer Science) get relative weight <strong>2</strong>.</li>
            </ul>
          </div>

          {standardWeightsPreview && standardWeightsPreview.batchesChanged === 0 ? (
            <div className="p-4 text-center bg-surface-muted/50 rounded border border-border space-y-1">
              <CheckCircle2 className="w-6 h-6 text-accent mx-auto" />
              <p className="text-sm font-semibold text-ink">All batches already adhere to standard weights</p>
              <p className="text-xs text-ink-muted">No subject weights need updating across {batches.length} batches.</p>
            </div>
          ) : standardWeightsPreview ? (
            <div className="space-y-3">
              <div className="p-3 bg-accent-soft/70 border border-accent/40 rounded text-xs text-ink font-semibold flex items-center justify-between">
                <span>Updates summary:</span>
                <span>
                  <strong>{standardWeightsPreview.batchesChanged}</strong> batch{standardWeightsPreview.batchesChanged !== 1 ? 'es' : ''} affected · <strong>{standardWeightsPreview.subjectsChanged}</strong> subject weight{standardWeightsPreview.subjectsChanged !== 1 ? 's' : ''} to update
                </span>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-ink uppercase tracking-wide block">
                  Preview of Changes (Sample Batches)
                </span>
                <div className="max-h-60 overflow-y-auto border border-border rounded divide-y divide-border text-xs">
                  {standardWeightsPreview.changes.slice(0, 4).map(ch => (
                    <div key={ch.batchId} className="p-2.5 space-y-1 bg-surface">
                      <div className="font-bold text-ink">{ch.batchName}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                        <div className="text-ink-muted">
                          <span className="font-semibold text-ink/70">Before:</span>{' '}
                          {ch.before.map(s => `${s.subject} x${s.count}`).join(', ')}
                        </div>
                        <div className="text-accent font-medium">
                          <span className="font-semibold text-primary">Standardized:</span>{' '}
                          {ch.after.map(s => `${s.subject} x${s.count}`).join(', ')}
                        </div>
                      </div>
                    </div>
                  ))}
                  {standardWeightsPreview.changes.length > 4 && (
                    <div className="p-2 text-center text-[11px] text-ink-muted italic bg-surface-muted/40">
                      + {standardWeightsPreview.changes.length - 4} more batch(es) will be updated with standard weights
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
