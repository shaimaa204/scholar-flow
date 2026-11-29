// Express API. The Gemini key lives only here, on the server; the browser calls /api/schedule.
import express, { type Request, type Response } from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import {
  buildSchedulePrompt,
  parseSchedule,
  validateScheduleRequest,
  ValidationError,
  type SchedulePlan,
  type ScheduleRequest,
} from '../shared/schedule';

export type ScheduleGenerator = (request: ScheduleRequest) => Promise<SchedulePlan[]>;

const MODEL = 'gemini-3-flash-preview';

export function geminiScheduleGenerator(apiKey: string): ScheduleGenerator {
  const ai = new GoogleGenAI({ apiKey });
  return async (request) => {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: buildSchedulePrompt(request),
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              startTime: { type: Type.STRING, description: 'HH:MM format' },
              endTime: { type: Type.STRING, description: 'HH:MM format' },
              activity: { type: Type.STRING, description: 'Subject name or break description' },
              type: { type: Type.STRING, enum: ['study', 'break', 'exam'] },
            },
            required: ['startTime', 'endTime', 'activity', 'type'],
          },
        },
      },
    });
    return parseSchedule(response.text);
  };
}

/** Very small per-IP limiter: enough to stop one visitor from draining the API quota. */
export function rateLimit(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: () => void) => {
    const now = Date.now();
    const key = req.ip ?? 'unknown';
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests, please try again later' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function createApp(generate: ScheduleGenerator | null) {
  const app = express();
  app.use(express.json({ limit: '20kb' }));

  app.post('/api/schedule', rateLimit(10, 60 * 60 * 1000), async (req, res) => {
    if (!generate) {
      res.status(503).json({ error: 'AI scheduling is not configured (GEMINI_API_KEY is missing on the server)' });
      return;
    }
    let request: ScheduleRequest;
    try {
      request = validateScheduleRequest(req.body);
    } catch (error) {
      if (error instanceof ValidationError) {
        res.status(400).json({ error: error.message });
        return;
      }
      throw error;
    }
    try {
      const plan = await generate(request);
      if (plan.length === 0) {
        res.status(502).json({ error: 'The AI returned no usable schedule, please try again' });
        return;
      }
      res.json({ plan });
    } catch (error) {
      console.error('Schedule generation failed:', error);
      res.status(502).json({ error: 'The AI service failed, please try again' });
    }
  });

  return app;
}
