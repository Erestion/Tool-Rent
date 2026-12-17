import express from 'express';
import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import { authRouter } from './routes/auth.js';
import { toolsRouter } from './routes/tools.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api', authRouter);
app.use('/api', toolsRouter);

  app.use((_req, res) => res.status(404).json({ error: 'Не знайдено' }));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Внутрішня помилка сервера' });
  });
  return app;
}
