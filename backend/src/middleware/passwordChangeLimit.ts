import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';

const attempts = new Map<string, { count: number; until: number }>();
export function passwordChangeLimit(req: AuthRequest, res: Response, next: NextFunction) {
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  const key = req.userId!;
  let entry = attempts.get(key);
  if (!entry) {
    if (attempts.size >= 1000) { res.status(503).json({ code: 'TRY_LATER' }); return; }
    entry = { count: 0, until: now + 15 * 60 * 1000 };
    attempts.set(key, entry);
  }
  if (entry.count >= 5) {
    res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)));
    res.status(429).json({ code: 'TRY_LATER' });
    return;
  }
  entry.count += 1;
  next();
}
