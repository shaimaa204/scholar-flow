// Starts the app. Development: Vite serves the React app with hot reload.
// Production (--prod): serves the built files from dist/. In both cases /api runs here.
import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { createApp, geminiScheduleGenerator } from './app';

const isProd = process.argv.includes('--prod');
const port = Number(process.env.PORT) || 3000;
const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) console.warn('GEMINI_API_KEY is not set: the app runs, but AI scheduling is disabled.');
const app = createApp(apiKey ? geminiScheduleGenerator(apiKey) : null);

if (isProd) {
  const dist = path.resolve('dist');
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
}

app.listen(port, () => console.log(`ScholarFlow running at http://localhost:${port}`));
