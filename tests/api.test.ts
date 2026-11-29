// Tests the /api/schedule route with a fake generator: no Gemini key or network needed.
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp, type ScheduleGenerator } from '../server/app';

const body = { availableHours: 2, subjects: ['Math'], tasks: [], exams: [] };
const plan = [{ startTime: '16:00', endTime: '16:45', activity: 'Math', type: 'study' as const }];

describe('POST /api/schedule', () => {
  it('returns the generated plan', async () => {
    const generate = vi.fn<ScheduleGenerator>().mockResolvedValue(plan);
    const res = await request(createApp(generate)).post('/api/schedule').send(body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ plan });
    expect(generate).toHaveBeenCalledWith({ ...body, dailyGoal: undefined });
  });

  it('rejects invalid input without calling the AI', async () => {
    const generate = vi.fn<ScheduleGenerator>();
    const res = await request(createApp(generate)).post('/api/schedule').send({ availableHours: 99 });
    expect(res.status).toBe(400);
    expect(generate).not.toHaveBeenCalled();
  });

  it('reports a missing API key clearly', async () => {
    const res = await request(createApp(null)).post('/api/schedule').send(body);
    expect(res.status).toBe(503);
    expect(res.body.error).toContain('GEMINI_API_KEY');
  });

  it('returns 502 when the AI fails or returns nothing usable', async () => {
    const failing = createApp(vi.fn<ScheduleGenerator>().mockRejectedValue(new Error('quota')));
    expect((await request(failing).post('/api/schedule').send(body)).status).toBe(502);
    const empty = createApp(vi.fn<ScheduleGenerator>().mockResolvedValue([]));
    expect((await request(empty).post('/api/schedule').send(body)).status).toBe(502);
  });

  it('limits each visitor to 10 requests per hour', async () => {
    const app = createApp(vi.fn<ScheduleGenerator>().mockResolvedValue(plan));
    for (let i = 0; i < 10; i++) {
      expect((await request(app).post('/api/schedule').send(body)).status).toBe(200);
    }
    expect((await request(app).post('/api/schedule').send(body)).status).toBe(429);
  });

  it('never sends the API key to the browser bundle', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('vite.config.ts', 'utf8')).not.toContain('GEMINI_API_KEY');
  });
});
