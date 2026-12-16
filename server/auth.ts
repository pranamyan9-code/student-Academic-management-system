import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export type UserRole =
  | 'PRINCIPAL'
  | 'HOD'
  | 'FACULTY'
  | 'STUDENT'
  | 'LIBRARY'
  | 'ACCOUNTS'
  | 'EXAMINATION'
  | 'ADMIN';

export const ALL_ROLES: UserRole[] = [
  'PRINCIPAL',
  'HOD',
  'FACULTY',
  'STUDENT',
  'LIBRARY',
  'ACCOUNTS',
  'EXAMINATION',
  'ADMIN',
];

export interface AuthUser {
  id: number;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  departmentId: number | null;
  departmentName: string | null;
  departmentCode: string | null;
  studentId: number | null;
  rollNumber: string | null;
  semester: number | null;
  csrfToken: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthUser;
    }
  }
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

interface SessionPayload {
  uid: number;
  role: UserRole;
  csrf: string;
  exp: number;
}

function signPayload(encodedPayload: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(encodedPayload).digest('base64url');
}

export function issueSessionToken(userId: number, role: UserRole): { token: string; csrfToken: string } {
  const csrfToken = crypto.randomBytes(24).toString('base64url');
  const payload: SessionPayload = {
    uid: userId,
    role,
    csrf: csrfToken,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(encoded);
  return { token: `${encoded}.${signature}`, csrfToken };
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = signPayload(encoded);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.uid !== 'number' || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function logAudit(
  req: Request,
  user: { id: number | null; username: string; role: string },
  action: string,
  entityType: string,
  entityId: string | number | null,
  details: string
): void {
  const ip =
    (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    '127.0.0.1';
  db.prepare(
    `INSERT INTO audit_logs (user_id, username, role, action, entity_type, entity_id, details, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(user.id, user.username, user.role, action, entityType, entityId != null ? String(entityId) : null, details, ip);
}

export function loadAuthUser(userId: number, csrfToken: string): AuthUser | null {
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.full_name, u.role, u.department_id, u.status,
              d.name AS dept_name, d.code AS dept_code,
              s.id AS student_id, s.roll_number, s.semester
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN students s ON s.user_id = u.id
       WHERE u.id = ?`
    )
    .get(userId) as
    | {
        id: number;
        username: string;
        email: string;
        full_name: string;
        role: UserRole;
        department_id: number | null;
        status: string;
        dept_name: string | null;
        dept_code: string | null;
        student_id: number | null;
        roll_number: string | null;
        semester: number | null;
      }
    | undefined;

  if (!row || row.status !== 'ACTIVE') return null;

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    departmentId: row.department_id,
    departmentName: row.dept_name,
    departmentCode: row.dept_code,
    studentId: row.student_id,
    rollNumber: row.roll_number,
    semester: row.semester,
    csrfToken,
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required. Please sign in to your role portal.' });
    return;
  }

  // Enforce CSRF token validation on all mutating HTTP methods
  const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  if (mutatingMethods.has(req.method.toUpperCase())) {
    const csrfHeader = (req.headers['x-csrf-token'] as string | undefined) || '';
    const a = Buffer.from(csrfHeader, 'utf8');
    const b = Buffer.from(payload.csrf, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Invalid or missing CSRF security token.' });
      return;
    }
  }

  const user = loadAuthUser(payload.uid, payload.csrf);
  if (!user) {
    res.status(401).json({ error: 'User session is no longer active.' });
    return;
  }
  req.authUser = user;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      logAudit(
        req,
        { id: req.authUser.id, username: req.authUser.username, role: req.authUser.role },
        'UNAUTHORIZED_ACCESS_ATTEMPT',
        'ENDPOINT',
        req.path,
        `Role ${req.authUser.role} attempted to access ${req.method} ${req.path}`
      );
      res.status(403).json({
        error: `Access denied. Role ${req.authUser.role} does not have permission for this resource.`,
      });
      return;
    }
    next();
  };
}

export function cleanText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}
