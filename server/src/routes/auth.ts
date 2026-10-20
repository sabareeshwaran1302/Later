import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { AppDeps } from '../deps';
import { conflict, unauthorized } from '../lib/errors';
import { requireAuth, signToken } from '../middleware/auth';
import { createLimiter } from '../middleware/rateLimit';

interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  email_alerts: boolean;
}

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80, 'That name is too long.'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(254),
  password: z
    .string()
    .min(8, 'Use at least 8 characters for the password.')
    .max(100, 'That password is too long.'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.').max(100),
});

function toUser(row: UserRow) {
  return { id: row.id, name: row.name, email: row.email, emailAlerts: row.email_alerts };
}
