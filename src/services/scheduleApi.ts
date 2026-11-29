// Browser side of the AI schedule feature. The Gemini key is never sent to the browser:
// this calls the app's own server, which calls Gemini.
import type { SchedulePlan, ScheduleRequest } from '../../shared/schedule';

export type { SchedulePlan };

export async function generateStudySchedule(request: ScheduleRequest): Promise<SchedulePlan[]> {
  const response = await fetch('/api/schedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data.plan as SchedulePlan[];
}
