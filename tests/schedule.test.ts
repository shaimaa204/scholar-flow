import { describe, expect, it } from 'vitest';
import {
  buildSchedulePrompt,
  LIMITS,
  parseSchedule,
  validateScheduleRequest,
  ValidationError,
} from '../shared/schedule';

const valid = { availableHours: 3, subjects: ['Math', ' Physics '], tasks: ['Algebra sheet'], exams: [] };

describe('validateScheduleRequest', () => {
  it('accepts a valid request and trims text', () => {
    expect(validateScheduleRequest(valid)).toEqual({
      availableHours: 3, subjects: ['Math', 'Physics'], tasks: ['Algebra sheet'], exams: [], dailyGoal: undefined,
    });
  });

  it.each([
    ['not an object', 'hello'],
    ['missing hours', { subjects: ['Math'] }],
    ['zero hours', { ...valid, availableHours: 0 }],
    ['too many hours', { ...valid, availableHours: LIMITS.maxHours + 1 }],
    ['hours as text', { ...valid, availableHours: '3' }],
    ['subjects not a list', { ...valid, subjects: 'Math' }],
    ['too many items', { ...valid, tasks: Array(LIMITS.maxItems + 1).fill('x') }],
    ['item too long', { ...valid, tasks: ['x'.repeat(LIMITS.maxTextLength + 1)] }],
    ['non-text item', { ...valid, exams: [42] }],
    ['nothing to plan', { availableHours: 2, subjects: [' '], tasks: [], exams: [] }],
  ])('rejects %s', (_name, body) => {
    expect(() => validateScheduleRequest(body)).toThrow(ValidationError);
  });
});

describe('buildSchedulePrompt', () => {
  it('includes the student data and a default goal', () => {
    const prompt = buildSchedulePrompt(validateScheduleRequest(valid));
    expect(prompt).toContain('3 hours');
    expect(prompt).toContain('Math, Physics');
    expect(prompt).toContain('Complete homework and review subjects');
    expect(prompt).toContain('Upcoming Exams/Quizzes: none listed');
  });
});

describe('parseSchedule', () => {
  it('returns valid items sorted by start time', () => {
    const text = JSON.stringify([
      { startTime: '17:00', endTime: '17:40', activity: 'Physics', type: 'study' },
      { startTime: '16:00', endTime: '16:45', activity: ' Math ', type: 'study', extra: 'ignored' },
      { startTime: '16:45', endTime: '17:00', activity: 'Break', type: 'break' },
    ]);
    expect(parseSchedule(text)).toEqual([
      { startTime: '16:00', endTime: '16:45', activity: 'Math', type: 'study' },
      { startTime: '16:45', endTime: '17:00', activity: 'Break', type: 'break' },
      { startTime: '17:00', endTime: '17:40', activity: 'Physics', type: 'study' },
    ]);
  });

  it('drops items with bad times, types or empty activities', () => {
    const text = JSON.stringify([
      { startTime: '4pm', endTime: '17:00', activity: 'Math', type: 'study' },
      { startTime: '18:00', endTime: '17:00', activity: 'Math', type: 'study' },
      { startTime: '16:00', endTime: '17:00', activity: 'Math', type: 'nap' },
      { startTime: '16:00', endTime: '17:00', activity: '  ', type: 'study' },
      { startTime: '19:00', endTime: '19:30', activity: 'Quiz review', type: 'exam' },
    ]);
    expect(parseSchedule(text)).toEqual([{ startTime: '19:00', endTime: '19:30', activity: 'Quiz review', type: 'exam' }]);
  });

  it.each([undefined, '', 'not json', '{"a": 1}'])('returns [] for unusable output: %s', (text) => {
    expect(parseSchedule(text)).toEqual([]);
  });
});
