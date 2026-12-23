import type { Response } from 'express';
import type { z } from 'zod';

export function validationError(res: Response, error: z.ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!fields[key]) fields[key] = issue.message;
  }
  return res.status(400).json({ error: 'Помилка валідації', fields });
}
