import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import { authRouter } from './routes/auth.js';
import { toolsRouter } from './routes/tools.js';
import { bookingsRouter } from './routes/bookings.js';
import { adminRouter } from './routes/admin.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api', authRouter);
  app.use('/api', toolsRouter);
  app.use('/api', bookingsRouter);
  app.use('/api', adminRouter);

  // Демо-режим: якщо зібрано фронтенд (frontend/dist), бекенд сам його роздає
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use((_req, res) => res.status(404).json({ error: 'Не знайдено' }));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Внутрішня помилка сервера' });
  });
  return app;
}
