// Shared by the browser and the server: request validation and response parsing
// for the AI study-schedule feature. No dependencies, so it is easy to test.

export interface SchedulePlan {
  startTime: string;
  endTime: string;
  activity: string;
  type: 'study' | 'break' | 'exam';
}

export interface ScheduleRequest {
  availableHours: number;
  subjects: string[];
  tasks: string[];
  exams: string[];
  dailyGoal?: string;
}

// Limits keep prompts (and API cost) bounded for any single request.
export const LIMITS = { maxHours: 12, maxItems: 30, maxTextLength: 200 } as const;

const PLAN_TYPES = new Set(['study', 'break', 'exam']);
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export class ValidationError extends Error {}

function textList(value: unknown, field: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > LIMITS.maxItems) {
    throw new ValidationError(`${field} must be a list of at most ${LIMITS.maxItems} items`);
  }
  return value.map((item) => {
    if (typeof item !== 'string' || item.length > LIMITS.maxTextLength) {
      throw new ValidationError(`${field} items must be text of at most ${LIMITS.maxTextLength} characters`);
    }
    return item.trim();
  }).filter(Boolean);
}

/** Checks an untrusted request body and returns a clean ScheduleRequest. */
export function validateScheduleRequest(body: unknown): ScheduleRequest {
  if (typeof body !== 'object' || body === null) throw new ValidationError('Request body must be a JSON object');
  const b = body as Record<string, unknown>;

  const hours = b.availableHours;
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0 || hours > LIMITS.maxHours) {
    throw new ValidationError(`availableHours must be a number between 0 and ${LIMITS.maxHours}`);
  }
  const dailyGoal = b.dailyGoal;
  if (dailyGoal !== undefined && (typeof dailyGoal !== 'string' || dailyGoal.length > LIMITS.maxTextLength)) {
    throw new ValidationError(`dailyGoal must be text of at most ${LIMITS.maxTextLength} characters`);
  }

  const request: ScheduleRequest = {
    availableHours: hours,
    subjects: textList(b.subjects, 'subjects'),
    tasks: textList(b.tasks, 'tasks'),
    exams: textList(b.exams, 'exams'),
    dailyGoal: (dailyGoal as string | undefined)?.trim() || undefined,
  };
  if (request.subjects.length + request.tasks.length + request.exams.length === 0) {
    throw new ValidationError('Add at least one subject, task or exam');
  }
  return request;
}

export function buildSchedulePrompt(r: ScheduleRequest): string {
  return `Generate a smart daily study schedule for a school student.
Available study hours today (after school): ${r.availableHours} hours.
Specific goal for today: ${r.dailyGoal || 'Complete homework and review subjects'}.
Subjects: ${r.subjects.join(', ') || 'none listed'}.
Homework/Tasks: ${r.tasks.join(', ') || 'none listed'}.
Upcoming Exams/Quizzes: ${r.exams.join(', ') || 'none listed'}.

Provide a structured plan with focused sessions (30-45 mins for school level) and short breaks.
Prioritize completing specific homework and then reviewing subjects with upcoming quizzes.`;
}

/**
 * Parses the model's JSON output. Items with a bad time or type are dropped instead of
 * reaching the UI; the result is sorted by start time.
 */
export function parseSchedule(text: string | undefined): SchedulePlan[] {
  if (!text) return [];
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];

  return data
    .filter((item): item is SchedulePlan =>
      typeof item === 'object' && item !== null &&
      TIME_RE.test(item.startTime) && TIME_RE.test(item.endTime) && item.startTime < item.endTime &&
      typeof item.activity === 'string' && item.activity.trim() !== '' &&
      PLAN_TYPES.has(item.type))
    .map(({ startTime, endTime, activity, type }) => ({ startTime, endTime, activity: activity.trim(), type }))
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
}
