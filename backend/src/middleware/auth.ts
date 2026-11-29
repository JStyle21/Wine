import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import User from '../models/User';

export interface AuthRequest extends Request {
  userId?: string;
  sessionVersion?: number;
}

export const auth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
      res.status(401).json({ message: 'No token, authorization denied' });
      return;
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) { res.status(503).json({ message: 'Authentication unavailable' }); return; }
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] }) as { userId: string; sessionVersion?: number };
    if (!decoded || typeof decoded.userId !== 'string' || !Types.ObjectId.isValid(decoded.userId) || !Number.isInteger(decoded.sessionVersion ?? 0) || (decoded.sessionVersion ?? 0) < 0) {
      res.status(401).json({ message: 'Token is not valid' });
      return;
    }
    let user;
    try { user = await User.findById(decoded.userId).select('sessionVersion').lean(); }
    catch { res.status(503).json({ message: 'Authentication unavailable' }); return; }
    // Legacy tokens remain valid until the account's first password change.
    if (!user || (user.sessionVersion || 0) !== (decoded.sessionVersion ?? 0)) {
      res.status(401).json({ message: 'Token is not valid' });
      return;
    }
    req.userId = decoded.userId;
    req.sessionVersion = decoded.sessionVersion ?? 0;
    next();
  } catch (error) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};
