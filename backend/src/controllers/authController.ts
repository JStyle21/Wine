import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import bcrypt from 'bcryptjs';
import { AuthRequest } from '../middleware/auth';

const generateToken = (userId: string, sessionVersion: number): string => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw Error('Authentication unavailable');
  return jwt.sign({ userId, sessionVersion }, secret);
};

export const register: express.RequestHandler = async (req, res, next) => {
  try {
    if (process.env.ALLOW_REGISTRATION === 'false') {
      res.status(403).json({ message: 'Registration is disabled' });
      return;
    }
    const { username, email, password } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({
      $or: [{ email }, { username }]
    });

    if (existingUser) {
      res.status(400).json({
        message: existingUser.email === email
          ? 'Email already registered'
          : 'Username already taken'
      });
      return;
    }

    // Create new user
    const user = new User({ username, email, password });
    await user.save();

    // Generate token
    const token = generateToken(String(user._id), user.sessionVersion || 0);

    res.status(201).json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    });
  } catch (error) {
    next(error);
  }
};

export const login: express.RequestHandler = async (req, res, next) => {
  try {
    const { username, password } = req.body;

    // Find user by username
    const user = await User.findOne({ username });
    if (!user) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }

    // Check password
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      res.status(401).json({ message: 'Invalid credentials' });
      return;
    }

    // Generate token
    const token = generateToken(String(user._id), user.sessionVersion || 0);

    res.json({
      token,
      user: {
        id: user._id,
        username: user.username,
        email: user.email
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getMe: express.RequestHandler = async (req: any, res, next) => {
  try {
    const user = await User.findById(req.userId).select('-password');
    if (!user) {
      res.status(404).json({ message: 'User not found' });
      return;
    }
    if ((user.sessionVersion || 0) !== (req.sessionVersion ?? 0)) {
      res.status(401).json({ message: 'Token is not valid' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json({ ...user.toObject(), token: generateToken(String(user._id), user.sessionVersion || 0) });
  } catch (error) {
    next(error);
  }
};

export const changePassword: express.RequestHandler = async (req: AuthRequest, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};
    if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 1024 || typeof newPassword !== 'string' || Array.from(newPassword).length < 10) {
      res.status(400).json({ code: 'PASSWORD_INVALID' });
      return;
    }
    if (Buffer.byteLength(newPassword, 'utf8') > 72) {
      res.status(400).json({ code: 'PASSWORD_TOO_LONG' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ code: 'PASSWORD_MISMATCH' });
      return;
    }
    if (newPassword === currentPassword) {
      res.status(400).json({ code: 'PASSWORD_UNCHANGED' });
      return;
    }
    const user = await User.findById(req.userId);
    if (!user || !(await user.comparePassword(currentPassword))) {
      res.status(400).json({ code: 'CURRENT_PASSWORD_INCORRECT' });
      return;
    }
    const hash = await bcrypt.hash(newPassword, 12);
    const result = await User.updateOne({ _id: user._id, password: user.password }, { $set: { password: hash }, $inc: { sessionVersion: 1 } });
    if (result.modifiedCount !== 1) {
      res.status(409).json({ code: 'PASSWORD_CONFLICT' });
      return;
    }
    res.json({ message: 'Password changed' });
  } catch (error) { next(error); }
};
