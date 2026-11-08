import { describe, it, expect, beforeEach } from 'vitest';
import { getDefaultSubjectWeights, DEFAULT_SUBJECT_NAMES } from '../utils/seedData';
import { calculateWeeklyQuotas } from '../utils/scheduler';
import { storage } from '../utils/storage';
import type { Batch } from '../types';

describe('Subject Weight Standardization Suite (A1 - A5)', () => {
  beforeEach(() => {
    storage.initialize();
  });

  describe('A1: getDefaultSubjectWeights helper', () => {
    it('assigns standard 2-2-2-2-1-1 weights for the standard 6 subjects', () => {
      const weights = getDefaultSubjectWeights(DEFAULT_SUBJECT_NAMES);
      const weightMap = Object.fromEntries(weights.map(w => [w.subject, w.count]));

      expect(weightMap['Physics']).toBe(2);
      expect(weightMap['Chemistry']).toBe(2);
      expect(weightMap['Mathematics']).toBe(2);
      expect(weightMap['Biology']).toBe(2);
      expect(weightMap['English']).toBe(1);
      expect(weightMap['K/H/S']).toBe(1);
    });

    it('assigns weight 2 to a single language subject', () => {
      const subjects = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English'];
      const weights = getDefaultSubjectWeights(subjects);
      const weightMap = Object.fromEntries(weights.map(w => [w.subject, w.count]));

      expect(weightMap['Physics']).toBe(2);
      expect(weightMap['Chemistry']).toBe(2);
      expect(weightMap['Mathematics']).toBe(2);
      expect(weightMap['Biology']).toBe(2);
      expect(weightMap['English']).toBe(2); // 1 language gets full share of 2
    });

    it('assigns weight 0.67 each when there are 3 languages in a batch', () => {
      const subjects = ['Physics', 'Chemistry', 'English', 'Kannada', 'Hindi'];
      const weights = getDefaultSubjectWeights(subjects);
      const weightMap = Object.fromEntries(weights.map(w => [w.subject, w.count]));

      expect(weightMap['Physics']).toBe(2);
      expect(weightMap['Chemistry']).toBe(2);
      expect(weightMap['English']).toBe(0.67);
      expect(weightMap['Kannada']).toBe(0.67);
      expect(weightMap['Hindi']).toBe(0.67);
    });

    it('assigns weight 2 to custom "Other" subjects (e.g. Computer Science, Electronics)', () => {
      const subjects = ['Physics', 'Chemistry', 'Mathematics', 'Computer Science', 'Electronics'];
      const weights = getDefaultSubjectWeights(subjects);
      const weightMap = Object.fromEntries(weights.map(w => [w.subject, w.count]));

      expect(weightMap['Physics']).toBe(2);
      expect(weightMap['Chemistry']).toBe(2);
      expect(weightMap['Mathematics']).toBe(2);
      expect(weightMap['Computer Science']).toBe(2);
      expect(weightMap['Electronics']).toBe(2);
    });
  });

  describe('A1/A3: Weekly Quota Calculation (calculateWeeklyQuotas)', () => {
    it('calculates targets 6, 6, 6, 6, 3, 3 for standard batch with 30 weekly slots (5 periods/day * 6 days)', () => {
      const batch: Batch = {
        id: 'test_batch_30',
        building: 'Building 1',
        yearCategory: 'First PU',
        name: 'Test Batch 30',
        roomNumber: '101',
        periods: [
          { startTime: '08:40', endTime: '10:00' },
          { startTime: '10:10', endTime: '11:40' },
          { startTime: '11:50', endTime: '13:20' },
          { startTime: '14:00', endTime: '15:30' },
          { startTime: '15:40', endTime: '17:10' },
          { startTime: '', endTime: '' },
        ],
        subjects: getDefaultSubjectWeights(DEFAULT_SUBJECT_NAMES),
      };

      const quotas = calculateWeeklyQuotas(batch, 6);
      expect(quotas['Physics']).toBe(6);
      expect(quotas['Chemistry']).toBe(6);
      expect(quotas['Mathematics']).toBe(6);
      expect(quotas['Biology']).toBe(6);
      expect(quotas['English']).toBe(3);
      expect(quotas['K/H/S']).toBe(3);

      const total = Object.values(quotas).reduce((sum, v) => sum + v, 0);
      expect(total).toBe(30);
    });

    it('calculates targets 7, 7, 7, 7, 4, 4 for standard batch with 36 weekly slots (6 periods/day * 6 days)', () => {
      const batch: Batch = {
        id: 'test_batch_36',
        building: 'Building 2',
        yearCategory: 'Second PU',
        name: 'Test Batch 36',
        roomNumber: '201',
        periods: [
          { startTime: '07:30', endTime: '09:00' },
          { startTime: '09:00', endTime: '10:30' },
          { startTime: '10:50', endTime: '12:20' },
          { startTime: '13:00', endTime: '14:30' },
          { startTime: '14:45', endTime: '16:15' },
          { startTime: '16:15', endTime: '17:30' },
        ],
        subjects: getDefaultSubjectWeights(DEFAULT_SUBJECT_NAMES),
      };

      const quotas = calculateWeeklyQuotas(batch, 6);
      expect(quotas['Physics']).toBe(7);
      expect(quotas['Chemistry']).toBe(7);
      expect(quotas['Mathematics']).toBe(7);
      expect(quotas['Biology']).toBe(7);
      expect(quotas['English']).toBe(4);
      expect(quotas['K/H/S']).toBe(4);

      const total = Object.values(quotas).reduce((sum, v) => sum + v, 0);
      expect(total).toBe(36);
    });
  });

  describe('A2: previewStandardWeights and applyStandardWeightsToAllBatches', () => {
    const oldWeightsBatch: Batch = {
      id: 'batch_old_1',
      building: 'Building 1',
      yearCategory: 'First PU',
      name: 'Charaka Old',
      roomNumber: '305',
      periods: [{ startTime: '08:40', endTime: '10:00' }],
      subjects: [
        { subject: 'Physics', count: 2, category: 'Core' },
        { subject: 'Chemistry', count: 2, category: 'Core' },
        { subject: 'Mathematics', count: 1, category: 'Core' }, // Old 1
        { subject: 'Biology', count: 1, category: 'Core' },     // Old 1
        { subject: 'English', count: 2, category: 'Language' }, // Old 2
        { subject: 'K/H/S', count: 2, category: 'Language' },   // Old 2
      ],
    };

    it('previewStandardWeights reports accurate counts and diffs without mutating state', () => {
      storage.setBatches([oldWeightsBatch]);

      const preview = storage.previewStandardWeights();
      expect(preview.batchesChanged).toBe(1);
      expect(preview.subjectsChanged).toBe(4); // Math, Bio, English, K/H/S
      expect(preview.changes.length).toBe(1);
      expect(preview.changes[0].batchName).toBe('Charaka Old');

      // Verify state was not mutated
      const stored = storage.getBatches();
      const mathSubj = stored[0].subjects.find(s => s.subject === 'Mathematics');
      expect(mathSubj?.count).toBe(1); // Still old weight
    });

    it('applyStandardWeightsToAllBatches updates all batches, logs an audit entry, and is idempotent', () => {
      storage.setBatches([oldWeightsBatch]);

      // First run: applies changes
      const report1 = storage.applyStandardWeightsToAllBatches();
      expect(report1.batchesChanged).toBe(1);
      expect(report1.subjectsChanged).toBe(4);

      const updated = storage.getBatches();
      const weightMap = Object.fromEntries(updated[0].subjects.map(s => [s.subject, s.count]));
      expect(weightMap['Physics']).toBe(2);
      expect(weightMap['Chemistry']).toBe(2);
      expect(weightMap['Mathematics']).toBe(2);
      expect(weightMap['Biology']).toBe(2);
      expect(weightMap['English']).toBe(1);
      expect(weightMap['K/H/S']).toBe(1);

      // Verify audit log entry
      const auditLogs = storage.getAuditLogs();
      const bulkLog = auditLogs.find(l => l.action === 'BATCH_UPDATE' && l.reason?.includes('Standardized subject weights'));
      expect(bulkLog).toBeDefined();

      // Second run: idempotent (0 changed)
      const report2 = storage.applyStandardWeightsToAllBatches();
      expect(report2.batchesChanged).toBe(0);
      expect(report2.subjectsChanged).toBe(0);
    });
  });

  describe('A1/A2: Importing a batch without weights assigns the new defaults', () => {
    it('assigns standard weights when batch subjects lack count property', () => {
      const rawSubjects = [
        { subject: 'Physics' },
        { subject: 'Chemistry' },
        { subject: 'Mathematics' },
        { subject: 'Biology' },
        { subject: 'English' },
        { subject: 'K/H/S' },
      ];

      const standardized = getDefaultSubjectWeights(rawSubjects);
      expect(standardized.map(s => `${s.subject}:${s.count}`)).toEqual([
        'Physics:2',
        'Chemistry:2',
        'Mathematics:2',
        'Biology:2',
        'English:1',
        'K/H/S:1',
      ]);
    });
  });
});
