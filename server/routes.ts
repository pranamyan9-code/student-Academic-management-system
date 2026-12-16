import bcrypt from 'bcryptjs';
import express, { type Request, type Response } from 'express';
import {
  ALL_ROLES,
  cleanText,
  issueSessionToken,
  loadAuthUser,
  logAudit,
  requireAuth,
  requireRole,
  type UserRole,
} from './auth.ts';
import { calculateGrade, db } from './db.ts';

export const apiRouter = express.Router();

// Health check
apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'UP', database: 'CONNECTED', timestamp: new Date().toISOString() });
});

// ============================================================================
// 1. AUTHENTICATION & ROLE PORTAL LOGIN
// ============================================================================
apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const username = cleanText(req.body?.username, 100);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const portalRole = cleanText(req.body?.portalRole, 30).toUpperCase() as UserRole;

  if (!username || !password || !ALL_ROLES.includes(portalRole)) {
    res.status(400).json({ error: 'Username, password, and a valid portal role are required.' });
    return;
  }

  const userRow = db
    .prepare(
      `SELECT id, username, email, password_hash, full_name, role, status
       FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)`
    )
    .get(username, username) as
    | {
        id: number;
        username: string;
        email: string;
        password_hash: string;
        full_name: string;
        role: UserRole;
        status: string;
      }
    | undefined;

  if (!userRow || !bcrypt.compareSync(password, userRow.password_hash)) {
    logAudit(
      req,
      { id: userRow?.id ?? null, username, role: portalRole },
      'LOGIN_FAILED',
      'AUTH',
      portalRole,
      `Invalid credentials attempted on ${portalRole} portal`
    );
    res.status(401).json({ error: 'Invalid username or password.' });
    return;
  }

  if (userRow.status !== 'ACTIVE') {
    res.status(403).json({ error: 'Account is suspended or inactive. Contact System Administrator.' });
    return;
  }

  if (userRow.role !== portalRole) {
    logAudit(
      req,
      { id: userRow.id, username: userRow.username, role: userRow.role },
      'PORTAL_MISMATCH',
      'AUTH',
      portalRole,
      `User with role ${userRow.role} attempted login on ${portalRole} portal`
    );
    res.status(403).json({
      error: `Role mismatch: Your account belongs to the ${userRow.role} portal, not the ${portalRole} portal.`,
    });
    return;
  }

  db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(userRow.id);
  const { token, csrfToken } = issueSessionToken(userRow.id, userRow.role);
  const authUser = loadAuthUser(userRow.id, csrfToken);

  logAudit(
    req,
    { id: userRow.id, username: userRow.username, role: userRow.role },
    'LOGIN_SUCCESS',
    'AUTH',
    userRow.id,
    `Signed in via ${portalRole} secure portal`
  );

  res.json({ token, user: authUser });
});

apiRouter.get('/auth/me', requireAuth, (req: Request, res: Response) => {
  res.json({ user: req.authUser });
});

apiRouter.post('/auth/logout', requireAuth, (req: Request, res: Response) => {
  if (req.authUser) {
    logAudit(
      req,
      { id: req.authUser.id, username: req.authUser.username, role: req.authUser.role },
      'LOGOUT',
      'AUTH',
      req.authUser.id,
      'User signed out cleanly'
    );
  }
  res.json({ ok: true });
});

// ============================================================================
// 2. ANNOUNCEMENTS & NOTIFICATIONS (ALL AUTHENTICATED ROLES)
// ============================================================================
apiRouter.get('/announcements', requireAuth, (req: Request, res: Response) => {
  const user = req.authUser!;
  const rows = db
    .prepare(
      `SELECT a.id, a.title, a.message, a.target_role, a.department_id, a.priority, a.created_at,
              u.full_name AS author_name, u.role AS author_role, d.code AS dept_code
       FROM announcements a
       LEFT JOIN users u ON u.id = a.created_by
       LEFT JOIN departments d ON d.id = a.department_id
       WHERE (a.target_role = 'ALL' OR a.target_role = ? OR ? IN ('PRINCIPAL','ADMIN'))
         AND (a.department_id IS NULL OR a.department_id = ? OR ? IN ('PRINCIPAL','ADMIN'))
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT 30`
    )
    .all(user.role, user.role, user.departmentId ?? -1, user.role);
  res.json({ announcements: rows });
});

apiRouter.post(
  '/announcements',
  requireAuth,
  requireRole('PRINCIPAL', 'HOD', 'LIBRARY', 'ACCOUNTS', 'EXAMINATION', 'ADMIN'),
  (req: Request, res: Response) => {
    const user = req.authUser!;
    const title = cleanText(req.body?.title, 160);
    const message = cleanText(req.body?.message, 1000);
    const targetRole = cleanText(req.body?.targetRole || 'ALL', 30).toUpperCase();
    const priority = cleanText(req.body?.priority || 'NORMAL', 20).toUpperCase();
    const departmentId =
      user.role === 'HOD'
        ? user.departmentId
        : req.body?.departmentId
        ? Number(req.body.departmentId)
        : null;

    if (!title || !message) {
      res.status(400).json({ error: 'Announcement title and message are required.' });
      return;
    }
    if (!['NORMAL', 'IMPORTANT', 'URGENT'].includes(priority)) {
      res.status(400).json({ error: 'Invalid priority level.' });
      return;
    }
    if (targetRole !== 'ALL' && !ALL_ROLES.includes(targetRole as UserRole)) {
      res.status(400).json({ error: 'Invalid target role.' });
      return;
    }

    const result = db
      .prepare(
        `INSERT INTO announcements (title, message, target_role, department_id, priority, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(title, message, targetRole, departmentId, priority, user.id);

    logAudit(req, user, 'CREATE_ANNOUNCEMENT', 'ANNOUNCEMENT', String(result.lastInsertRowid), `Published "${title}" to ${targetRole}`);
    res.status(201).json({ id: result.lastInsertRowid, message: 'Announcement published.' });
  }
);

apiRouter.delete(
  '/announcements/:id',
  requireAuth,
  requireRole('PRINCIPAL', 'ADMIN', 'HOD', 'LIBRARY', 'ACCOUNTS', 'EXAMINATION'),
  (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const row = db.prepare('SELECT id, created_by, title FROM announcements WHERE id = ?').get(id) as
      | { id: number; created_by: number; title: string }
      | undefined;
    if (!row) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    const user = req.authUser!;
    if (!['PRINCIPAL', 'ADMIN'].includes(user.role) && row.created_by !== user.id) {
      res.status(403).json({ error: 'You can only delete announcements you created.' });
      return;
    }
    db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
    logAudit(req, user, 'DELETE_ANNOUNCEMENT', 'ANNOUNCEMENT', id, `Removed announcement "${row.title}"`);
    res.json({ ok: true });
  }
);

// ============================================================================
// 3. SHARED DIRECTORY & REFERENCE DATA
// ============================================================================
apiRouter.get('/directory/departments', requireAuth, (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT d.*,
              (SELECT COUNT(*) FROM students s WHERE s.department_id = d.id) AS student_count,
              (SELECT COUNT(*) FROM faculty_profiles f WHERE f.department_id = d.id) AS faculty_count,
              (SELECT COUNT(*) FROM subjects sub WHERE sub.department_id = d.id) AS subject_count
       FROM departments d ORDER BY d.code ASC`
    )
    .all();
  res.json({ departments: rows });
});

apiRouter.get('/directory/students', requireAuth, (req: Request, res: Response) => {
  const user = req.authUser!;
  if (user.role === 'STUDENT') {
    res.status(403).json({ error: 'Students cannot list institutional student directory.' });
    return;
  }

  const search = cleanText(req.query.search, 100);
  const deptFilter = req.query.departmentId ? Number(req.query.departmentId) : null;
  const semFilter = req.query.semester ? Number(req.query.semester) : null;
  const statusFilter = cleanText(req.query.status, 20);
  const page = Math.max(1, Number(req.query.page || 1));
  const pageSize = Math.min(50, Math.max(5, Number(req.query.pageSize || 10)));
  const offset = (page - 1) * pageSize;

  const conditions: string[] = ['1=1'];
  const params: unknown[] = [];

  if (user.role === 'HOD' && user.departmentId) {
    conditions.push('s.department_id = ?');
    params.push(user.departmentId);
  } else if (deptFilter) {
    conditions.push('s.department_id = ?');
    params.push(deptFilter);
  }

  if (semFilter) {
    conditions.push('s.semester = ?');
    params.push(semFilter);
  }
  if (statusFilter) {
    conditions.push('s.academic_status = ?');
    params.push(statusFilter);
  }
  if (search) {
    conditions.push('(LOWER(s.full_name) LIKE ? OR LOWER(s.roll_number) LIKE ? OR LOWER(s.email) LIKE ?)');
    const q = `%${search.toLowerCase()}%`;
    params.push(q, q, q);
  }

  const whereSql = conditions.join(' AND ');
  const total = (db.prepare(`SELECT COUNT(*) AS c FROM students s WHERE ${whereSql}`).get(...params) as { c: number }).c;

  const rows = db
    .prepare(
      `SELECT s.*, d.code AS dept_code, d.name AS dept_name,
              ROUND(COALESCE((SELECT AVG(CASE WHEN a.status IN ('PRESENT','LATE') THEN 100.0 ELSE 0.0 END)
                              FROM attendance a WHERE a.student_id = s.id), 0), 1) AS attendance_pct
       FROM students s
       JOIN departments d ON d.id = s.department_id
       WHERE ${whereSql}
       ORDER BY s.roll_number ASC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  res.json({
    students: rows,
    pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
  });
});

// ============================================================================
// 4. PRINCIPAL DASHBOARD
// ============================================================================
apiRouter.get('/principal/overview', requireAuth, requireRole('PRINCIPAL', 'ADMIN'), (_req: Request, res: Response) => {
  const kpis = {
    totalStudents: (db.prepare('SELECT COUNT(*) AS c FROM students').get() as { c: number }).c,
    activeStudents: (db.prepare("SELECT COUNT(*) AS c FROM students WHERE academic_status = 'ACTIVE'").get() as { c: number }).c,
    totalFaculty: (db.prepare('SELECT COUNT(*) AS c FROM faculty_profiles').get() as { c: number }).c,
    totalDepartments: (db.prepare('SELECT COUNT(*) AS c FROM departments').get() as { c: number }).c,
    avgAttendance: (
      db.prepare("SELECT ROUND(COALESCE(AVG(CASE WHEN status IN ('PRESENT','LATE') THEN 100.0 ELSE 0.0 END), 0), 1) AS v FROM attendance").get() as { v: number }
    ).v,
    examPassRate: (
      db.prepare("SELECT ROUND(COALESCE(AVG(CASE WHEN result_status = 'PASS' THEN 100.0 ELSE 0.0 END), 0), 1) AS v FROM exam_marks WHERE published = 1").get() as { v: number }
    ).v,
    totalFeeCollected: (db.prepare('SELECT COALESCE(SUM(paid_amount), 0) AS v FROM fee_accounts').get() as { v: number }).v,
    totalFeePending: (db.prepare('SELECT COALESCE(SUM(pending_amount), 0) AS v FROM fee_accounts').get() as { v: number }).v,
    overdueBooks: (db.prepare("SELECT COUNT(*) AS c FROM library_transactions WHERE status = 'OVERDUE'").get() as { c: number }).c,
  };

  const departmentStats = db
    .prepare(
      `SELECT d.id, d.code, d.name, d.hod_name, d.building, d.intake_capacity,
              (SELECT COUNT(*) FROM students s WHERE s.department_id = d.id) AS student_count,
              (SELECT COUNT(*) FROM faculty_profiles f WHERE f.department_id = d.id) AS faculty_count,
              ROUND(COALESCE((SELECT AVG(s.cgpa) FROM students s WHERE s.department_id = d.id), 0), 2) AS avg_cgpa,
              ROUND(COALESCE((SELECT AVG(CASE WHEN a.status IN ('PRESENT','LATE') THEN 100.0 ELSE 0.0 END)
                              FROM attendance a JOIN students s ON s.id = a.student_id
                              WHERE s.department_id = d.id), 0), 1) AS attendance_pct
       FROM departments d
       ORDER BY d.code ASC`
    )
    .all();

  const facultyList = db
    .prepare(
      `SELECT fp.id, fp.employee_code, fp.designation, fp.qualification, fp.specialization, fp.joining_date,
              u.full_name, u.email, u.phone, u.role, d.code AS dept_code, d.name AS dept_name,
              (SELECT COUNT(*) FROM subjects sub WHERE sub.faculty_user_id = u.id) AS subject_count
       FROM faculty_profiles fp
       JOIN users u ON u.id = fp.user_id
       JOIN departments d ON d.id = fp.department_id
       ORDER BY d.code, fp.employee_code`
    )
    .all();

  const recentAudit = db
    .prepare('SELECT id, username, role, action, entity_type, details, created_at FROM audit_logs ORDER BY id DESC LIMIT 12')
    .all();

  const examSummary = db
    .prepare(
      `SELECT sub.code, sub.name, d.code AS dept_code,
              COUNT(em.id) AS appeared,
              SUM(CASE WHEN em.result_status = 'PASS' THEN 1 ELSE 0 END) AS passed,
              ROUND(AVG(em.total_marks), 1) AS avg_marks
       FROM exam_marks em
       JOIN subjects sub ON sub.id = em.subject_id
       JOIN departments d ON d.id = sub.department_id
       GROUP BY sub.id`
    )
    .all();

  res.json({ kpis, departmentStats, facultyList, recentAudit, examSummary });
});

// ============================================================================
// 5. HOD DASHBOARD
// ============================================================================
apiRouter.get('/hod/overview', requireAuth, requireRole('HOD', 'PRINCIPAL', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const deptId = user.role === 'HOD' ? user.departmentId : Number(req.query.departmentId || 1);
  if (!deptId) {
    res.status(400).json({ error: 'Department ID is required for HOD overview.' });
    return;
  }

  const department = db.prepare('SELECT * FROM departments WHERE id = ?').get(deptId);
  const faculty = db
    .prepare(
      `SELECT fp.*, u.id AS user_id, u.full_name, u.email, u.phone,
              (SELECT COUNT(*) FROM subjects sub WHERE sub.faculty_user_id = u.id) AS subject_count
       FROM faculty_profiles fp
       JOIN users u ON u.id = fp.user_id
       WHERE fp.department_id = ?
       ORDER BY fp.employee_code`
    )
    .all(deptId);

  const subjects = db
    .prepare(
      `SELECT sub.*, u.full_name AS faculty_name
       FROM subjects sub
       LEFT JOIN users u ON u.id = sub.faculty_user_id
       WHERE sub.department_id = ?
       ORDER BY sub.semester, sub.code`
    )
    .all(deptId);

  const timetable = db
    .prepare(
      `SELECT t.*, sub.code AS subject_code, sub.name AS subject_name, u.full_name AS faculty_name
       FROM timetable t
       JOIN subjects sub ON sub.id = t.subject_id
       JOIN users u ON u.id = t.faculty_user_id
       WHERE t.department_id = ?
       ORDER BY CASE t.day_of_week
         WHEN 'MONDAY' THEN 1 WHEN 'TUESDAY' THEN 2 WHEN 'WEDNESDAY' THEN 3
         WHEN 'THURSDAY' THEN 4 WHEN 'FRIDAY' THEN 5 ELSE 6 END, t.time_slot`
    )
    .all(deptId);

  const subjectPerformance = db
    .prepare(
      `SELECT sub.code, sub.name, sub.semester,
              COUNT(em.id) AS evaluated_count,
              ROUND(COALESCE(AVG(em.total_marks), 0), 1) AS avg_marks,
              ROUND(COALESCE(AVG(CASE WHEN em.result_status = 'PASS' THEN 100.0 ELSE 0.0 END), 0), 1) AS pass_pct,
              ROUND(COALESCE((SELECT AVG(CASE WHEN a.status IN ('PRESENT','LATE') THEN 100.0 ELSE 0.0 END)
                              FROM attendance a WHERE a.subject_id = sub.id), 0), 1) AS attendance_pct
       FROM subjects sub
       LEFT JOIN exam_marks em ON em.subject_id = sub.id
       WHERE sub.department_id = ?
       GROUP BY sub.id
       ORDER BY sub.semester, sub.code`
    )
    .all(deptId);

  const studentsSummary = db
    .prepare(
      `SELECT COUNT(*) AS total,
              ROUND(COALESCE(AVG(cgpa), 0), 2) AS avg_cgpa,
              SUM(CASE WHEN academic_status = 'PROBATION' THEN 1 ELSE 0 END) AS probation_count
       FROM students WHERE department_id = ?`
    )
    .get(deptId);

  res.json({ department, faculty, subjects, timetable, subjectPerformance, studentsSummary });
});

apiRouter.post('/hod/timetable', requireAuth, requireRole('HOD', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const departmentId = user.role === 'HOD' ? user.departmentId! : Number(req.body?.departmentId);
  const semester = Number(req.body?.semester);
  const section = cleanText(req.body?.section || 'A', 5).toUpperCase();
  const dayOfWeek = cleanText(req.body?.dayOfWeek, 15).toUpperCase();
  const timeSlot = cleanText(req.body?.timeSlot, 40);
  const subjectId = Number(req.body?.subjectId);
  const roomNumber = cleanText(req.body?.roomNumber, 30);

  const sub = db.prepare('SELECT id, faculty_user_id, department_id FROM subjects WHERE id = ?').get(subjectId) as
    | { id: number; faculty_user_id: number; department_id: number }
    | undefined;
  if (!sub || sub.department_id !== departmentId) {
    res.status(400).json({ error: 'Selected subject does not belong to this department.' });
    return;
  }
  if (!semester || !timeSlot || !roomNumber || !['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'].includes(dayOfWeek)) {
    res.status(400).json({ error: 'Valid day, time slot, semester, and room number are required.' });
    return;
  }

  const r = db
    .prepare(
      `INSERT INTO timetable (department_id, semester, section, day_of_week, time_slot, subject_id, faculty_user_id, room_number)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(departmentId, semester, section, dayOfWeek, timeSlot, subjectId, sub.faculty_user_id, roomNumber);

  logAudit(req, user, 'ADD_TIMETABLE_SLOT', 'TIMETABLE', String(r.lastInsertRowid), `Scheduled subject ${subjectId} on ${dayOfWeek} ${timeSlot}`);
  res.status(201).json({ id: r.lastInsertRowid });
});

apiRouter.delete('/hod/timetable/:id', requireAuth, requireRole('HOD', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const id = Number(req.params.id);
  const row = db.prepare('SELECT id, department_id FROM timetable WHERE id = ?').get(id) as { id: number; department_id: number } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Timetable entry not found.' });
    return;
  }
  if (user.role === 'HOD' && row.department_id !== user.departmentId) {
    res.status(403).json({ error: 'Cannot modify timetable for another department.' });
    return;
  }
  db.prepare('DELETE FROM timetable WHERE id = ?').run(id);
  logAudit(req, user, 'DELETE_TIMETABLE_SLOT', 'TIMETABLE', id, `Removed timetable slot #${id}`);
  res.json({ ok: true });
});

// ============================================================================
// 6. FACULTY DASHBOARD
// ============================================================================
apiRouter.get('/faculty/overview', requireAuth, requireRole('FACULTY', 'HOD', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const subjects = db
    .prepare(
      `SELECT sub.*, d.code AS dept_code, d.name AS dept_name,
              (SELECT COUNT(*) FROM students s WHERE s.department_id = sub.department_id AND s.semester = sub.semester) AS enrolled_count
       FROM subjects sub
       JOIN departments d ON d.id = sub.department_id
       WHERE sub.faculty_user_id = ? OR ? IN ('ADMIN')
       ORDER BY sub.semester, sub.code`
    )
    .all(user.id, user.role);

  const timetable = db
    .prepare(
      `SELECT t.*, sub.code AS subject_code, sub.name AS subject_name
       FROM timetable t
       JOIN subjects sub ON sub.id = t.subject_id
       WHERE t.faculty_user_id = ?
       ORDER BY CASE t.day_of_week
         WHEN 'MONDAY' THEN 1 WHEN 'TUESDAY' THEN 2 WHEN 'WEDNESDAY' THEN 3
         WHEN 'THURSDAY' THEN 4 WHEN 'FRIDAY' THEN 5 ELSE 6 END, t.time_slot`
    )
    .all(user.id);

  const assignments = db
    .prepare(
      `SELECT a.*, sub.code AS subject_code, sub.name AS subject_name,
              (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) AS submission_count
       FROM assignments a
       JOIN subjects sub ON sub.id = a.subject_id
       WHERE a.faculty_user_id = ? OR ? IN ('ADMIN')
       ORDER BY a.due_date ASC`
    )
    .all(user.id, user.role);

  const submissions = db
    .prepare(
      `SELECT sub.*, a.title AS assignment_title, a.max_marks, st.roll_number, st.full_name AS student_name, s.code AS subject_code
       FROM assignment_submissions sub
       JOIN assignments a ON a.id = sub.assignment_id
       JOIN subjects s ON s.id = a.subject_id
       JOIN students st ON st.id = sub.student_id
       WHERE a.faculty_user_id = ? OR ? IN ('ADMIN')
       ORDER BY sub.submitted_at DESC`
    )
    .all(user.id, user.role);

  const messages = db
    .prepare(
      `SELECT m.*, d.code AS dept_code
       FROM faculty_messages m
       LEFT JOIN departments d ON d.id = m.department_id
       WHERE m.sender_user_id = ?
       ORDER BY m.created_at DESC LIMIT 15`
    )
    .all(user.id);

  res.json({ subjects, timetable, assignments, submissions, messages });
});

apiRouter.get('/faculty/subject/:subjectId/roster', requireAuth, requireRole('FACULTY', 'HOD', 'ADMIN'), (req: Request, res: Response) => {
  const subjectId = Number(req.params.subjectId);
  const date = cleanText(req.query.date, 20) || new Date().toISOString().slice(0, 10);
  const sub = db.prepare('SELECT * FROM subjects WHERE id = ?').get(subjectId) as
    | { id: number; department_id: number; semester: number; faculty_user_id: number; code: string; name: string }
    | undefined;
  if (!sub) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }

  const roster = db
    .prepare(
      `SELECT s.id AS student_id, s.roll_number, s.full_name, s.semester, s.section,
              a.status AS day_status, a.remarks AS day_remarks,
              em.internal_marks, em.external_marks, em.total_marks, em.grade,
              ROUND(COALESCE((SELECT AVG(CASE WHEN att.status IN ('PRESENT','LATE') THEN 100.0 ELSE 0.0 END)
                              FROM attendance att WHERE att.student_id = s.id AND att.subject_id = ?), 0), 1) AS subject_attendance_pct
       FROM students s
       LEFT JOIN attendance a ON a.student_id = s.id AND a.subject_id = ? AND a.attendance_date = ?
       LEFT JOIN exam_marks em ON em.student_id = s.id AND em.subject_id = ? AND em.semester = s.semester
       WHERE s.department_id = ? AND s.semester = ?
       ORDER BY s.roll_number ASC`
    )
    .all(subjectId, subjectId, date, subjectId, sub.department_id, sub.semester);

  res.json({ subject: sub, date, roster });
});

apiRouter.post('/faculty/attendance', requireAuth, requireRole('FACULTY', 'HOD', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const subjectId = Number(req.body?.subjectId);
  const date = cleanText(req.body?.date, 20);
  const records = Array.isArray(req.body?.records) ? req.body.records : [];

  if (!subjectId || !/^\d{4}-\d{2}-\d{2}$/.test(date) || records.length === 0) {
    res.status(400).json({ error: 'Valid subjectId, YYYY-MM-DD date, and attendance records are required.' });
    return;
  }

  const upsert = db.prepare(
    `INSERT INTO attendance (student_id, subject_id, attendance_date, status, marked_by, remarks)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(student_id, subject_id, attendance_date)
     DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by, remarks = excluded.remarks`
  );

  const tx = db.transaction(() => {
    for (const rec of records) {
      const studentId = Number(rec.studentId);
      const status = cleanText(rec.status, 15).toUpperCase();
      const remarks = cleanText(rec.remarks || '', 200) || null;
      if (!studentId || !['PRESENT', 'ABSENT', 'LATE'].includes(status)) {
        throw new Error('Invalid attendance status entry.');
      }
      upsert.run(studentId, subjectId, date, status, user.id, remarks);
    }
  });

  try {
    tx();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save attendance.' });
    return;
  }

  logAudit(req, user, 'MARK_ATTENDANCE', 'ATTENDANCE', `${subjectId}:${date}`, `Marked attendance for ${records.length} students on ${date}`);
  res.json({ ok: true, count: records.length });
});

apiRouter.post('/faculty/internal-marks', requireAuth, requireRole('FACULTY', 'HOD', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const subjectId = Number(req.body?.subjectId);
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];

  const sub = db.prepare('SELECT id, semester, code FROM subjects WHERE id = ?').get(subjectId) as
    | { id: number; semester: number; code: string }
    | undefined;
  if (!sub || entries.length === 0) {
    res.status(400).json({ error: 'Valid subject and marks entries are required.' });
    return;
  }

  const tx = db.transaction(() => {
    for (const entry of entries) {
      const studentId = Number(entry.studentId);
      const internalMarks = Number(entry.internalMarks);
      if (!studentId || Number.isNaN(internalMarks) || internalMarks < 0 || internalMarks > 40) {
        throw new Error('Internal marks must be between 0 and 40.');
      }
      const existing = db
        .prepare('SELECT id, external_marks FROM exam_marks WHERE student_id = ? AND subject_id = ? AND semester = ?')
        .get(studentId, subjectId, sub.semester) as { id: number; external_marks: number } | undefined;

      const externalMarks = existing ? existing.external_marks : 0;
      const total = internalMarks + externalMarks;
      const g = calculateGrade(total);

      if (existing) {
        db.prepare(
          `UPDATE exam_marks
           SET internal_marks = ?, total_marks = ?, grade = ?, grade_points = ?, result_status = ?, updated_by = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(internalMarks, total, g.grade, g.points, g.status, user.id, existing.id);
      } else {
        db.prepare(
          `INSERT INTO exam_marks (student_id, subject_id, semester, internal_marks, external_marks, total_marks, grade, grade_points, result_status, published, updated_by)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, 0, ?)`
        ).run(studentId, subjectId, sub.semester, internalMarks, total, g.grade, g.points, g.status, user.id);
      }
    }
  });

  try {
    tx();
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save internal marks.' });
    return;
  }

  logAudit(req, user, 'UPDATE_INTERNAL_MARKS', 'EXAM_MARKS', sub.code, `Updated internal marks for ${entries.length} students in ${sub.code}`);
  res.json({ ok: true });
});

apiRouter.post('/faculty/assignments', requireAuth, requireRole('FACULTY', 'HOD', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const subjectId = Number(req.body?.subjectId);
  const title = cleanText(req.body?.title, 180);
  const description = cleanText(req.body?.description, 1000);
  const dueDate = cleanText(req.body?.dueDate, 20);
  const maxMarks = Number(req.body?.maxMarks || 20);

  if (!subjectId || !title || !description || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || maxMarks < 5 || maxMarks > 100) {
    res.status(400).json({ error: 'Valid subject, title, description, due date (YYYY-MM-DD), and max marks (5–100) are required.' });
    return;
  }

  const r = db
    .prepare(
      `INSERT INTO assignments (subject_id, faculty_user_id, title, description, due_date, max_marks)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(subjectId, user.id, title, description, dueDate, maxMarks);

  logAudit(req, user, 'CREATE_ASSIGNMENT', 'ASSIGNMENT', String(r.lastInsertRowid), `Published assignment "${title}"`);
  res.status(201).json({ id: r.lastInsertRowid });
});

apiRouter.post('/faculty/submissions/:id/grade', requireAuth, requireRole('FACULTY', 'HOD', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const id = Number(req.params.id);
  const marksAwarded = Number(req.body?.marksAwarded);
  const feedback = cleanText(req.body?.feedback || '', 400);

  const sub = db
    .prepare(
      `SELECT sub.id, a.max_marks FROM assignment_submissions sub
       JOIN assignments a ON a.id = sub.assignment_id WHERE sub.id = ?`
    )
    .get(id) as { id: number; max_marks: number } | undefined;

  if (!sub) {
    res.status(404).json({ error: 'Submission not found.' });
    return;
  }
  if (Number.isNaN(marksAwarded) || marksAwarded < 0 || marksAwarded > sub.max_marks) {
    res.status(400).json({ error: `Marks must be between 0 and ${sub.max_marks}.` });
    return;
  }

  db.prepare(`UPDATE assignment_submissions SET marks_awarded = ?, feedback = ?, status = 'GRADED' WHERE id = ?`).run(
    marksAwarded,
    feedback,
    id
  );
  logAudit(req, user, 'GRADE_SUBMISSION', 'ASSIGNMENT_SUBMISSION', id, `Graded submission #${id} with ${marksAwarded}/${sub.max_marks}`);
  res.json({ ok: true });
});

apiRouter.post('/faculty/messages', requireAuth, requireRole('FACULTY', 'HOD', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const departmentId = req.body?.departmentId ? Number(req.body.departmentId) : user.departmentId;
  const semester = req.body?.semester ? Number(req.body.semester) : 5;
  const subjectLine = cleanText(req.body?.subjectLine, 160);
  const body = cleanText(req.body?.body, 1000);

  if (!subjectLine || !body) {
    res.status(400).json({ error: 'Subject line and message body are required.' });
    return;
  }

  const r = db
    .prepare(`INSERT INTO faculty_messages (sender_user_id, department_id, semester, subject_line, body) VALUES (?, ?, ?, ?, ?)`)
    .run(user.id, departmentId, semester, subjectLine, body);

  logAudit(req, user, 'SEND_FACULTY_MESSAGE', 'FACULTY_MESSAGE', String(r.lastInsertRowid), `Sent message "${subjectLine}"`);
  res.status(201).json({ id: r.lastInsertRowid });
});

// ============================================================================
// 7. STUDENT DASHBOARD (STRICTLY SCOPED TO SIGNED-IN STUDENT)
// ============================================================================
apiRouter.get('/student/overview', requireAuth, requireRole('STUDENT'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const student = db
    .prepare(
      `SELECT s.*, d.code AS dept_code, d.name AS dept_name, d.hod_name
       FROM students s
       JOIN departments d ON d.id = s.department_id
       WHERE s.user_id = ?`
    )
    .get(user.id) as
    | {
        id: number;
        department_id: number;
        semester: number;
        section: string;
        roll_number: string;
        full_name: string;
        cgpa: number;
      }
    | undefined;

  if (!student) {
    res.status(404).json({ error: 'Student profile is not linked to this user account.' });
    return;
  }

  const attendanceBySubject = db
    .prepare(
      `SELECT sub.id AS subject_id, sub.code, sub.name,
              COUNT(a.id) AS total_classes,
              SUM(CASE WHEN a.status IN ('PRESENT','LATE') THEN 1 ELSE 0 END) AS attended_classes,
              ROUND(COALESCE(AVG(CASE WHEN a.status IN ('PRESENT','LATE') THEN 100.0 ELSE 0.0 END), 0), 1) AS percentage
       FROM subjects sub
       LEFT JOIN attendance a ON a.subject_id = sub.id AND a.student_id = ?
       WHERE sub.department_id = ? AND sub.semester = ?
       GROUP BY sub.id
       ORDER BY sub.code`
    )
    .all(student.id, student.department_id, student.semester);

  const recentAttendance = db
    .prepare(
      `SELECT a.attendance_date, a.status, a.remarks, sub.code AS subject_code, sub.name AS subject_name
       FROM attendance a
       JOIN subjects sub ON sub.id = a.subject_id
       WHERE a.student_id = ?
       ORDER BY a.attendance_date DESC LIMIT 20`
    )
    .all(student.id);

  const timetable = db
    .prepare(
      `SELECT t.*, sub.code AS subject_code, sub.name AS subject_name, u.full_name AS faculty_name
       FROM timetable t
       JOIN subjects sub ON sub.id = t.subject_id
       JOIN users u ON u.id = t.faculty_user_id
       WHERE t.department_id = ? AND t.semester = ? AND t.section = ?
       ORDER BY CASE t.day_of_week
         WHEN 'MONDAY' THEN 1 WHEN 'TUESDAY' THEN 2 WHEN 'WEDNESDAY' THEN 3
         WHEN 'THURSDAY' THEN 4 WHEN 'FRIDAY' THEN 5 ELSE 6 END, t.time_slot`
    )
    .all(student.department_id, student.semester, student.section);

  const examResults = db
    .prepare(
      `SELECT em.*, sub.code AS subject_code, sub.name AS subject_name, sub.credits
       FROM exam_marks em
       JOIN subjects sub ON sub.id = em.subject_id
       WHERE em.student_id = ? AND em.published = 1
       ORDER BY em.semester DESC, sub.code ASC`
    )
    .all(student.id);

  const examSchedules = db
    .prepare(
      `SELECT es.*, sub.code AS subject_code, sub.name AS subject_name
       FROM exam_schedules es
       JOIN subjects sub ON sub.id = es.subject_id
       WHERE es.department_id = ? AND es.semester = ?
       ORDER BY es.exam_date ASC`
    )
    .all(student.department_id, student.semester);

  const assignments = db
    .prepare(
      `SELECT a.*, sub.code AS subject_code, sub.name AS subject_name, u.full_name AS faculty_name,
              asub.id AS submission_id, asub.submission_text, asub.submitted_at, asub.marks_awarded, asub.feedback, asub.status AS submission_status
       FROM assignments a
       JOIN subjects sub ON sub.id = a.subject_id
       JOIN users u ON u.id = a.faculty_user_id
       LEFT JOIN assignment_submissions asub ON asub.assignment_id = a.id AND asub.student_id = ?
       WHERE sub.department_id = ? AND sub.semester = ?
       ORDER BY a.due_date ASC`
    )
    .all(student.id, student.department_id, student.semester);

  const feeAccounts = db
    .prepare('SELECT * FROM fee_accounts WHERE student_id = ? ORDER BY semester DESC')
    .all(student.id);

  const feePayments = db
    .prepare('SELECT * FROM fee_payments WHERE student_id = ? ORDER BY paid_at DESC')
    .all(student.id);

  const libraryLoans = db
    .prepare(
      `SELECT lt.*, b.title, b.author, b.isbn
       FROM library_transactions lt
       JOIN library_books b ON b.id = lt.book_id
       WHERE lt.student_id = ?
       ORDER BY lt.issue_date DESC`
    )
    .all(student.id);

  const facultyMessages = db
    .prepare(
      `SELECT m.*, u.full_name AS sender_name
       FROM faculty_messages m
       JOIN users u ON u.id = m.sender_user_id
       WHERE (m.department_id IS NULL OR m.department_id = ?) AND (m.semester IS NULL OR m.semester = ?)
       ORDER BY m.created_at DESC LIMIT 10`
    )
    .all(student.department_id, student.semester);

  res.json({
    student,
    attendanceBySubject,
    recentAttendance,
    timetable,
    examResults,
    examSchedules,
    assignments,
    feeAccounts,
    feePayments,
    libraryLoans,
    facultyMessages,
  });
});

apiRouter.post('/student/assignments/:assignmentId/submit', requireAuth, requireRole('STUDENT'), (req: Request, res: Response) => {
  const user = req.authUser!;
  if (!user.studentId) {
    res.status(404).json({ error: 'Student profile missing.' });
    return;
  }
  const assignmentId = Number(req.params.assignmentId);
  const submissionText = cleanText(req.body?.submissionText, 2000);
  if (!assignmentId || !submissionText) {
    res.status(400).json({ error: 'Submission notes or repository link are required.' });
    return;
  }

  db.prepare(
    `INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, status)
     VALUES (?, ?, ?, 'SUBMITTED')
     ON CONFLICT(assignment_id, student_id)
     DO UPDATE SET submission_text = excluded.submission_text, submitted_at = datetime('now'), status = 'SUBMITTED'`
  ).run(assignmentId, user.studentId, submissionText);

  logAudit(req, user, 'SUBMIT_ASSIGNMENT', 'ASSIGNMENT', assignmentId, `Student ${user.rollNumber} submitted assignment #${assignmentId}`);
  res.status(201).json({ ok: true });
});

// ============================================================================
// 8. LIBRARY DASHBOARD
// ============================================================================
apiRouter.get('/library/overview', requireAuth, requireRole('LIBRARY', 'PRINCIPAL', 'ADMIN'), (req: Request, res: Response) => {
  const search = cleanText(req.query.search, 100);
  const statusFilter = cleanText(req.query.status, 20);

  const bookWhere = search
    ? `WHERE LOWER(b.title) LIKE ? OR LOWER(b.author) LIKE ? OR LOWER(b.isbn) LIKE ? OR LOWER(b.category) LIKE ?`
    : '';
  const bookParams = search
    ? [`%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`]
    : [];

  const books = db
    .prepare(
      `SELECT b.*, d.code AS dept_code
       FROM library_books b
       LEFT JOIN departments d ON d.id = b.department_id
       ${bookWhere}
       ORDER BY b.title ASC`
    )
    .all(...bookParams);

  const txConditions: string[] = ['1=1'];
  const txParams: unknown[] = [];
  if (statusFilter && ['ISSUED', 'RETURNED', 'OVERDUE'].includes(statusFilter)) {
    txConditions.push('lt.status = ?');
    txParams.push(statusFilter);
  }
  if (search) {
    txConditions.push('(LOWER(b.title) LIKE ? OR LOWER(s.full_name) LIKE ? OR LOWER(s.roll_number) LIKE ?)');
    const q = `%${search.toLowerCase()}%`;
    txParams.push(q, q, q);
  }

  const transactions = db
    .prepare(
      `SELECT lt.*, b.title AS book_title, b.isbn, s.roll_number, s.full_name AS student_name, d.code AS dept_code
       FROM library_transactions lt
       JOIN library_books b ON b.id = lt.book_id
       JOIN students s ON s.id = lt.student_id
       JOIN departments d ON d.id = s.department_id
       WHERE ${txConditions.join(' AND ')}
       ORDER BY CASE lt.status WHEN 'OVERDUE' THEN 1 WHEN 'ISSUED' THEN 2 ELSE 3 END, lt.due_date ASC`
    )
    .all(...txParams);

  const stats = db
    .prepare(
      `SELECT
        (SELECT COALESCE(SUM(total_copies), 0) FROM library_books) AS total_copies,
        (SELECT COALESCE(SUM(available_copies), 0) FROM library_books) AS available_copies,
        (SELECT COUNT(*) FROM library_transactions WHERE status = 'ISSUED') AS active_issued,
        (SELECT COUNT(*) FROM library_transactions WHERE status = 'OVERDUE') AS overdue_count,
        (SELECT COALESCE(SUM(fine_amount), 0) FROM library_transactions WHERE fine_paid = 0) AS unpaid_fines`
    )
    .get();

  res.json({ books, transactions, stats });
});

apiRouter.post('/library/books', requireAuth, requireRole('LIBRARY', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const isbn = cleanText(req.body?.isbn, 40);
  const title = cleanText(req.body?.title, 180);
  const author = cleanText(req.body?.author, 120);
  const category = cleanText(req.body?.category, 80);
  const shelfLocation = cleanText(req.body?.shelfLocation, 40);
  const totalCopies = Number(req.body?.totalCopies || 1);
  const departmentId = req.body?.departmentId ? Number(req.body.departmentId) : null;

  if (!isbn || !title || !author || !category || !shelfLocation || totalCopies < 1) {
    res.status(400).json({ error: 'All book fields and at least 1 copy are required.' });
    return;
  }

  try {
    const r = db
      .prepare(
        `INSERT INTO library_books (isbn, title, author, category, department_id, shelf_location, total_copies, available_copies)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(isbn, title, author, category, departmentId, shelfLocation, totalCopies, totalCopies);
    logAudit(req, user, 'ADD_BOOK', 'LIBRARY_BOOK', String(r.lastInsertRowid), `Added "${title}" (${totalCopies} copies)`);
    res.status(201).json({ id: r.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'A book with this ISBN already exists in the catalog.' });
  }
});

apiRouter.post('/library/issue', requireAuth, requireRole('LIBRARY', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const bookId = Number(req.body?.bookId);
  const studentId = Number(req.body?.studentId);
  const days = Math.min(30, Math.max(1, Number(req.body?.days || 14)));

  const book = db.prepare('SELECT id, title, available_copies FROM library_books WHERE id = ?').get(bookId) as
    | { id: number; title: string; available_copies: number }
    | undefined;
  const student = db.prepare('SELECT id, roll_number FROM students WHERE id = ?').get(studentId) as
    | { id: number; roll_number: string }
    | undefined;

  if (!book || !student) {
    res.status(404).json({ error: 'Book or student record not found.' });
    return;
  }
  if (book.available_copies < 1) {
    res.status(400).json({ error: 'No copies available for this title.' });
    return;
  }

  const issueDate = new Date().toISOString().slice(0, 10);
  const dueDateObj = new Date(Date.now() + days * 86400000);
  const dueDate = dueDateObj.toISOString().slice(0, 10);

  const tx = db.transaction(() => {
    db.prepare('UPDATE library_books SET available_copies = available_copies - 1 WHERE id = ?').run(bookId);
    return db
      .prepare(
        `INSERT INTO library_transactions (book_id, student_id, issue_date, due_date, status, processed_by)
         VALUES (?, ?, ?, ?, 'ISSUED', ?)`
      )
      .run(bookId, studentId, issueDate, dueDate, user.id);
  });

  const result = tx();
  logAudit(req, user, 'ISSUE_BOOK', 'LIBRARY_TX', String(result.lastInsertRowid), `Issued "${book.title}" to ${student.roll_number}`);
  res.status(201).json({ id: result.lastInsertRowid });
});

apiRouter.post('/library/return/:txId', requireAuth, requireRole('LIBRARY', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const txId = Number(req.params.txId);
  const record = db.prepare('SELECT * FROM library_transactions WHERE id = ?').get(txId) as
    | { id: number; book_id: number; due_date: string; status: string; fine_amount: number }
    | undefined;

  if (!record || record.status === 'RETURNED') {
    res.status(400).json({ error: 'Active library transaction not found.' });
    return;
  }

  const today = new Date();
  const returnDate = today.toISOString().slice(0, 10);
  const due = new Date(record.due_date);
  const rateRow = db.prepare("SELECT config_value FROM system_configs WHERE config_key = 'LIBRARY_DAILY_FINE_INR'").get() as
    | { config_value: string }
    | undefined;
  const dailyRate = Number(rateRow?.config_value || 10);
  const overdueDays = Math.max(0, Math.floor((today.getTime() - due.getTime()) / 86400000));
  const fine = Math.max(record.fine_amount, overdueDays * dailyRate);

  const tx = db.transaction(() => {
    db.prepare('UPDATE library_books SET available_copies = available_copies + 1 WHERE id = ?').run(record.book_id);
    db.prepare(
      `UPDATE library_transactions
       SET return_date = ?, fine_amount = ?, fine_paid = ?, status = 'RETURNED', processed_by = ?
       WHERE id = ?`
    ).run(returnDate, fine, fine === 0 ? 1 : 0, user.id, txId);
  });
  tx();

  logAudit(req, user, 'RETURN_BOOK', 'LIBRARY_TX', txId, `Returned transaction #${txId} (Fine: ₹${fine})`);
  res.json({ ok: true, fine });
});

apiRouter.post('/library/collect-fine/:txId', requireAuth, requireRole('LIBRARY', 'ACCOUNTS', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const txId = Number(req.params.txId);
  const r = db.prepare('UPDATE library_transactions SET fine_paid = 1 WHERE id = ?').run(txId);
  if (r.changes === 0) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }
  logAudit(req, user, 'COLLECT_LIBRARY_FINE', 'LIBRARY_TX', txId, `Marked overdue fine paid for transaction #${txId}`);
  res.json({ ok: true });
});

// ============================================================================
// 9. ACCOUNTS DASHBOARD
// ============================================================================
apiRouter.get('/accounts/overview', requireAuth, requireRole('ACCOUNTS', 'PRINCIPAL', 'ADMIN'), (req: Request, res: Response) => {
  const search = cleanText(req.query.search, 100);
  const statusFilter = cleanText(req.query.status, 20);

  const conditions: string[] = ['1=1'];
  const params: unknown[] = [];
  if (statusFilter && ['PAID', 'PARTIAL', 'PENDING', 'OVERDUE'].includes(statusFilter)) {
    conditions.push('fa.status = ?');
    params.push(statusFilter);
  }
  if (search) {
    conditions.push('(LOWER(s.full_name) LIKE ? OR LOWER(s.roll_number) LIKE ?)');
    const q = `%${search.toLowerCase()}%`;
    params.push(q, q);
  }

  const feeAccounts = db
    .prepare(
      `SELECT fa.*, s.roll_number, s.full_name AS student_name, s.email, d.code AS dept_code
       FROM fee_accounts fa
       JOIN students s ON s.id = fa.student_id
       JOIN departments d ON d.id = s.department_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY CASE fa.status WHEN 'OVERDUE' THEN 1 WHEN 'PENDING' THEN 2 WHEN 'PARTIAL' THEN 3 ELSE 4 END, fa.due_date ASC`
    )
    .all(...params);

  const payments = db
    .prepare(
      `SELECT fp.*, s.roll_number, s.full_name AS student_name, d.code AS dept_code, fa.semester, fa.academic_year
       FROM fee_payments fp
       JOIN students s ON s.id = fp.student_id
       JOIN departments d ON d.id = s.department_id
       JOIN fee_accounts fa ON fa.id = fp.fee_account_id
       ORDER BY fp.paid_at DESC LIMIT 50`
    )
    .all();

  const summary = db
    .prepare(
      `SELECT COALESCE(SUM(total_amount), 0) AS total_billed,
              COALESCE(SUM(paid_amount), 0) AS total_collected,
              COALESCE(SUM(pending_amount), 0) AS total_pending,
              SUM(CASE WHEN status = 'OVERDUE' THEN 1 ELSE 0 END) AS overdue_accounts,
              SUM(CASE WHEN status = 'PAID' THEN 1 ELSE 0 END) AS paid_accounts
       FROM fee_accounts`
    )
    .get();

  const modeBreakdown = db
    .prepare(
      `SELECT payment_mode, COUNT(*) AS tx_count, COALESCE(SUM(amount), 0) AS total_amount
       FROM fee_payments GROUP BY payment_mode`
    )
    .all();

  res.json({ feeAccounts, payments, summary, modeBreakdown });
});

apiRouter.post('/accounts/fee-accounts', requireAuth, requireRole('ACCOUNTS', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const studentId = Number(req.body?.studentId);
  const semester = Number(req.body?.semester);
  const academicYear = cleanText(req.body?.academicYear || '2026-27', 20);
  const tuitionFee = Number(req.body?.tuitionFee || 0);
  const hostelLibraryFee = Number(req.body?.hostelLibraryFee || 0);
  const examFee = Number(req.body?.examFee || 0);
  const dueDate = cleanText(req.body?.dueDate, 20);

  if (!studentId || !semester || tuitionFee < 0 || hostelLibraryFee < 0 || examFee < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    res.status(400).json({ error: 'Valid student, semester, non-negative fee amounts, and due date are required.' });
    return;
  }

  const total = tuitionFee + hostelLibraryFee + examFee;
  try {
    const r = db
      .prepare(
        `INSERT INTO fee_accounts (student_id, academic_year, semester, tuition_fee, hostel_library_fee, exam_fee, total_amount, paid_amount, pending_amount, due_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'PENDING')`
      )
      .run(studentId, academicYear, semester, tuitionFee, hostelLibraryFee, examFee, total, total, dueDate);
    logAudit(req, user, 'CREATE_FEE_ACCOUNT', 'FEE_ACCOUNT', String(r.lastInsertRowid), `Created fee ledger ₹${total} for student #${studentId}`);
    res.status(201).json({ id: r.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'A fee ledger already exists for this student, semester, and academic year.' });
  }
});

apiRouter.post('/accounts/payments', requireAuth, requireRole('ACCOUNTS', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const feeAccountId = Number(req.body?.feeAccountId);
  const amount = Number(req.body?.amount);
  const paymentMode = cleanText(req.body?.paymentMode, 25).toUpperCase();
  const transactionRef = cleanText(req.body?.transactionRef, 80);

  if (!feeAccountId || Number.isNaN(amount) || amount <= 0 || !['UPI', 'NET_BANKING', 'CARD', 'BANK_CHALLAN', 'CASH'].includes(paymentMode) || !transactionRef) {
    res.status(400).json({ error: 'Valid fee account, positive amount, payment mode, and reference number are required.' });
    return;
  }

  const account = db.prepare('SELECT * FROM fee_accounts WHERE id = ?').get(feeAccountId) as
    | { id: number; student_id: number; total_amount: number; paid_amount: number; pending_amount: number }
    | undefined;
  if (!account) {
    res.status(404).json({ error: 'Fee account not found.' });
    return;
  }
  if (amount > account.pending_amount) {
    res.status(400).json({ error: `Payment exceeds pending balance of ₹${account.pending_amount}.` });
    return;
  }

  const receiptNumber = `RCP-2026-${Math.floor(1000 + Math.random() * 9000)}-${Date.now().toString().slice(-3)}`;

  const tx = db.transaction(() => {
    const newPaid = account.paid_amount + amount;
    const newPending = Math.max(0, account.total_amount - newPaid);
    const newStatus = newPending === 0 ? 'PAID' : 'PARTIAL';

    db.prepare('UPDATE fee_accounts SET paid_amount = ?, pending_amount = ?, status = ? WHERE id = ?').run(
      newPaid,
      newPending,
      newStatus,
      feeAccountId
    );
    return db
      .prepare(
        `INSERT INTO fee_payments (fee_account_id, student_id, receipt_number, amount, payment_mode, transaction_ref, collected_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(feeAccountId, account.student_id, receiptNumber, amount, paymentMode, transactionRef, user.id);
  });

  const paymentRow = tx();
  logAudit(req, user, 'COLLECT_FEE_PAYMENT', 'FEE_PAYMENT', receiptNumber, `Collected ₹${amount} via ${paymentMode} (Receipt ${receiptNumber})`);
  res.status(201).json({ id: paymentRow.lastInsertRowid, receiptNumber });
});

// ============================================================================
// 10. EXAMINATION DEPARTMENT DASHBOARD
// ============================================================================
apiRouter.get('/examination/overview', requireAuth, requireRole('EXAMINATION', 'PRINCIPAL', 'ADMIN'), (req: Request, res: Response) => {
  const deptFilter = req.query.departmentId ? Number(req.query.departmentId) : null;
  const semFilter = req.query.semester ? Number(req.query.semester) : null;
  const search = cleanText(req.query.search, 100);

  const schedules = db
    .prepare(
      `SELECT es.*, sub.code AS subject_code, sub.name AS subject_name, d.code AS dept_code
       FROM exam_schedules es
       JOIN subjects sub ON sub.id = es.subject_id
       JOIN departments d ON d.id = es.department_id
       ORDER BY es.exam_date ASC`
    )
    .all();

  const conditions: string[] = ['1=1'];
  const params: unknown[] = [];
  if (deptFilter) {
    conditions.push('s.department_id = ?');
    params.push(deptFilter);
  }
  if (semFilter) {
    conditions.push('em.semester = ?');
    params.push(semFilter);
  }
  if (search) {
    conditions.push('(LOWER(s.full_name) LIKE ? OR LOWER(s.roll_number) LIKE ? OR LOWER(sub.code) LIKE ?)');
    const q = `%${search.toLowerCase()}%`;
    params.push(q, q, q);
  }

  const marksLedger = db
    .prepare(
      `SELECT em.*, s.roll_number, s.full_name AS student_name, d.code AS dept_code,
              sub.code AS subject_code, sub.name AS subject_name, sub.credits
       FROM exam_marks em
       JOIN students s ON s.id = em.student_id
       JOIN departments d ON d.id = s.department_id
       JOIN subjects sub ON sub.id = em.subject_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY s.roll_number ASC, sub.code ASC`
    )
    .all(...params);

  const gradeDistribution = db
    .prepare('SELECT grade, COUNT(*) AS count FROM exam_marks GROUP BY grade ORDER BY grade ASC')
    .all();

  const subjects = db
    .prepare('SELECT sub.*, d.code AS dept_code FROM subjects sub JOIN departments d ON d.id = sub.department_id ORDER BY d.code, sub.semester, sub.code')
    .all();

  res.json({ schedules, marksLedger, gradeDistribution, subjects });
});

apiRouter.post('/examination/schedules', requireAuth, requireRole('EXAMINATION', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const examName = cleanText(req.body?.examName, 160);
  const subjectId = Number(req.body?.subjectId);
  const examDate = cleanText(req.body?.examDate, 20);
  const startTime = cleanText(req.body?.startTime, 20);
  const endTime = cleanText(req.body?.endTime, 20);
  const roomNumber = cleanText(req.body?.roomNumber, 40);
  const examType = cleanText(req.body?.examType || 'END_SEMESTER', 25).toUpperCase();

  const sub = db.prepare('SELECT id, department_id, semester, code FROM subjects WHERE id = ?').get(subjectId) as
    | { id: number; department_id: number; semester: number; code: string }
    | undefined;

  if (!sub || !examName || !/^\d{4}-\d{2}-\d{2}$/.test(examDate) || !startTime || !endTime || !roomNumber) {
    res.status(400).json({ error: 'All exam schedule fields including valid subject and date are required.' });
    return;
  }

  const r = db
    .prepare(
      `INSERT INTO exam_schedules (exam_name, department_id, semester, subject_id, exam_date, start_time, end_time, room_number, exam_type, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED')`
    )
    .run(examName, sub.department_id, sub.semester, subjectId, examDate, startTime, endTime, roomNumber, examType);

  logAudit(req, user, 'CREATE_EXAM_SCHEDULE', 'EXAM_SCHEDULE', String(r.lastInsertRowid), `Scheduled ${sub.code} exam on ${examDate}`);
  res.status(201).json({ id: r.lastInsertRowid });
});

apiRouter.put('/examination/schedules/:id/status', requireAuth, requireRole('EXAMINATION', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const id = Number(req.params.id);
  const status = cleanText(req.body?.status, 20).toUpperCase();
  if (!['SCHEDULED', 'COMPLETED', 'POSTPONED'].includes(status)) {
    res.status(400).json({ error: 'Invalid schedule status.' });
    return;
  }
  db.prepare('UPDATE exam_schedules SET status = ? WHERE id = ?').run(status, id);
  logAudit(req, user, 'UPDATE_EXAM_STATUS', 'EXAM_SCHEDULE', id, `Updated exam schedule #${id} to ${status}`);
  res.json({ ok: true });
});

apiRouter.post('/examination/marks', requireAuth, requireRole('EXAMINATION', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const studentId = Number(req.body?.studentId);
  const subjectId = Number(req.body?.subjectId);
  const internalMarks = Number(req.body?.internalMarks);
  const externalMarks = Number(req.body?.externalMarks);
  const published = req.body?.published ? 1 : 0;

  const sub = db.prepare('SELECT id, semester, code FROM subjects WHERE id = ?').get(subjectId) as
    | { id: number; semester: number; code: string }
    | undefined;
  if (!sub || !studentId || Number.isNaN(internalMarks) || Number.isNaN(externalMarks) || internalMarks < 0 || internalMarks > 40 || externalMarks < 0 || externalMarks > 60) {
    res.status(400).json({ error: 'Valid student, subject, internal (0-40), and external (0-60) marks are required.' });
    return;
  }

  const total = internalMarks + externalMarks;
  const g = calculateGrade(total);

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO exam_marks (student_id, subject_id, semester, internal_marks, external_marks, total_marks, grade, grade_points, result_status, published, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(student_id, subject_id, semester)
       DO UPDATE SET internal_marks = excluded.internal_marks, external_marks = excluded.external_marks,
                     total_marks = excluded.total_marks, grade = excluded.grade, grade_points = excluded.grade_points,
                     result_status = excluded.result_status, published = excluded.published,
                     updated_by = excluded.updated_by, updated_at = datetime('now')`
    ).run(studentId, subjectId, sub.semester, internalMarks, externalMarks, total, g.grade, g.points, g.status, published, user.id);

    const avgRow = db
      .prepare('SELECT ROUND(COALESCE(AVG(grade_points), 0), 2) AS new_cgpa FROM exam_marks WHERE student_id = ?')
      .get(studentId) as { new_cgpa: number };
    db.prepare('UPDATE students SET cgpa = ? WHERE id = ?').run(avgRow.new_cgpa, studentId);
  });
  tx();

  logAudit(req, user, 'SAVE_EXAM_MARKS', 'EXAM_MARKS', `${studentId}:${sub.code}`, `Recorded marks ${total}/100 (Grade ${g.grade}) for student #${studentId}`);
  res.json({ ok: true, total, grade: g.grade, resultStatus: g.status });
});

apiRouter.post('/examination/publish', requireAuth, requireRole('EXAMINATION', 'ADMIN'), (req: Request, res: Response) => {
  const user = req.authUser!;
  const departmentId = req.body?.departmentId ? Number(req.body.departmentId) : null;
  const semester = req.body?.semester ? Number(req.body.semester) : null;
  const publish = req.body?.publish !== false ? 1 : 0;

  let sql = 'UPDATE exam_marks SET published = ? WHERE 1=1';
  const params: unknown[] = [publish];
  if (semester) {
    sql += ' AND semester = ?';
    params.push(semester);
  }
  if (departmentId) {
    sql += ' AND subject_id IN (SELECT id FROM subjects WHERE department_id = ?)';
    params.push(departmentId);
  }
  const r = db.prepare(sql).run(...params);
  logAudit(req, user, 'PUBLISH_EXAM_RESULTS', 'EXAM_MARKS', `${departmentId ?? 'ALL'}:${semester ?? 'ALL'}`, `${publish ? 'Published' : 'Unpublished'} ${r.changes} exam mark records`);
  res.json({ ok: true, updated: r.changes });
});

apiRouter.get('/examination/report-card/:studentId', requireAuth, (req: Request, res: Response) => {
  const user = req.authUser!;
  const studentId = Number(req.params.studentId);
  if (user.role === 'STUDENT' && user.studentId !== studentId) {
    res.status(403).json({ error: 'You can only view your own report card.' });
    return;
  }

  const student = db
    .prepare(
      `SELECT s.*, d.code AS dept_code, d.name AS dept_name
       FROM students s JOIN departments d ON d.id = s.department_id WHERE s.id = ?`
    )
    .get(studentId);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  const marks = db
    .prepare(
      `SELECT em.*, sub.code AS subject_code, sub.name AS subject_name, sub.credits
       FROM exam_marks em
       JOIN subjects sub ON sub.id = em.subject_id
       WHERE em.student_id = ? ${user.role === 'STUDENT' ? 'AND em.published = 1' : ''}
       ORDER BY em.semester, sub.code`
    )
    .all(studentId);

  res.json({ student, marks });
});

// ============================================================================
// 11. ADMIN DASHBOARD (USERS, ROLES, DEPARTMENTS, SUBJECTS, CONFIGS, AUDIT)
// ============================================================================
apiRouter.get('/admin/overview', requireAuth, requireRole('ADMIN', 'PRINCIPAL'), (req: Request, res: Response) => {
  const search = cleanText(req.query.search, 100);
  const roleFilter = cleanText(req.query.role, 30).toUpperCase();

  const conditions: string[] = ['1=1'];
  const params: unknown[] = [];
  if (roleFilter && ALL_ROLES.includes(roleFilter as UserRole)) {
    conditions.push('u.role = ?');
    params.push(roleFilter);
  }
  if (search) {
    conditions.push('(LOWER(u.full_name) LIKE ? OR LOWER(u.username) LIKE ? OR LOWER(u.email) LIKE ?)');
    const q = `%${search.toLowerCase()}%`;
    params.push(q, q, q);
  }

  const users = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.full_name, u.role, u.department_id, u.phone, u.status, u.last_login_at, u.created_at,
              d.code AS dept_code, d.name AS dept_name
       FROM users u
       LEFT JOIN departments d ON d.id = u.department_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY u.id ASC`
    )
    .all(...params);

  const departments = db
    .prepare(
      `SELECT d.*,
              (SELECT COUNT(*) FROM students s WHERE s.department_id = d.id) AS student_count,
              (SELECT COUNT(*) FROM faculty_profiles f WHERE f.department_id = d.id) AS faculty_count
       FROM departments d ORDER BY d.code`
    )
    .all();

  const subjects = db
    .prepare(
      `SELECT sub.*, d.code AS dept_code, u.full_name AS faculty_name
       FROM subjects sub
       JOIN departments d ON d.id = sub.department_id
       LEFT JOIN users u ON u.id = sub.faculty_user_id
       ORDER BY d.code, sub.semester, sub.code`
    )
    .all();

  const configs = db.prepare('SELECT * FROM system_configs ORDER BY config_key ASC').all();

  const auditLogs = db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100')
    .all();

  const roleCounts = db.prepare('SELECT role, COUNT(*) AS count FROM users GROUP BY role ORDER BY role').all();

  res.json({ users, departments, subjects, configs, auditLogs, roleCounts });
});

apiRouter.post('/admin/users', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
  const actor = req.authUser!;
  const username = cleanText(req.body?.username, 60);
  const email = cleanText(req.body?.email, 120);
  const fullName = cleanText(req.body?.fullName, 120);
  const role = cleanText(req.body?.role, 30).toUpperCase() as UserRole;
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const phone = cleanText(req.body?.phone || '', 30);
  const departmentId = req.body?.departmentId ? Number(req.body.departmentId) : null;

  if (!username || !email || !fullName || !ALL_ROLES.includes(role) || password.length < 8) {
    res.status(400).json({ error: 'Username, email, full name, valid role, and password (min 8 chars) are required.' });
    return;
  }

  const hash = bcrypt.hashSync(password, 10);
  try {
    const r = db
      .prepare(
        `INSERT INTO users (username, email, password_hash, full_name, role, department_id, phone, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`
      )
      .run(username, email, hash, fullName, role, departmentId, phone);

    logAudit(req, actor, 'CREATE_USER', 'USER', String(r.lastInsertRowid), `Created ${role} account "${username}"`);
    res.status(201).json({ id: r.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'Username or email already exists.' });
  }
});

apiRouter.put('/admin/users/:id/status', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
  const actor = req.authUser!;
  const id = Number(req.params.id);
  const status = cleanText(req.body?.status, 20).toUpperCase();
  if (!['ACTIVE', 'SUSPENDED', 'INACTIVE'].includes(status)) {
    res.status(400).json({ error: 'Invalid account status.' });
    return;
  }
  if (id === actor.id && status !== 'ACTIVE') {
    res.status(400).json({ error: 'Cannot suspend your own active admin account.' });
    return;
  }
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, id);
  logAudit(req, actor, 'UPDATE_USER_STATUS', 'USER', id, `Changed user #${id} status to ${status}`);
  res.json({ ok: true });
});

apiRouter.post('/admin/students', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
  const actor = req.authUser!;
  const rollNumber = cleanText(req.body?.rollNumber, 40).toUpperCase();
  const fullName = cleanText(req.body?.fullName, 120);
  const email = cleanText(req.body?.email, 120);
  const phone = cleanText(req.body?.phone, 30);
  const departmentId = Number(req.body?.departmentId);
  const semester = Number(req.body?.semester || 1);
  const section = cleanText(req.body?.section || 'A', 5).toUpperCase();
  const batchYear = Number(req.body?.batchYear || 2026);
  const guardianName = cleanText(req.body?.guardianName || 'Parent / Guardian', 120);
  const guardianPhone = cleanText(req.body?.guardianPhone || phone, 30);
  const address = cleanText(req.body?.address || 'Campus Hostel / Local', 250);

  if (!rollNumber || !fullName || !email || !phone || !departmentId) {
    res.status(400).json({ error: 'Roll number, full name, email, phone, and department are required.' });
    return;
  }

  try {
    const r = db
      .prepare(
        `INSERT INTO students (roll_number, full_name, email, phone, department_id, semester, section, batch_year, guardian_name, guardian_phone, address, cgpa, academic_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.0, 'ACTIVE')`
      )
      .run(rollNumber, fullName, email, phone, departmentId, semester, section, batchYear, guardianName, guardianPhone, address);

    logAudit(req, actor, 'ENROLL_STUDENT', 'STUDENT', rollNumber, `Enrolled student ${fullName} (${rollNumber})`);
    res.status(201).json({ id: r.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'Student with this roll number or email already exists.' });
  }
});

apiRouter.post('/admin/departments', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
  const actor = req.authUser!;
  const code = cleanText(req.body?.code, 15).toUpperCase();
  const name = cleanText(req.body?.name, 140);
  const hodName = cleanText(req.body?.hodName, 120);
  const building = cleanText(req.body?.building, 120);
  const intakeCapacity = Number(req.body?.intakeCapacity || 60);

  if (!code || !name || !building) {
    res.status(400).json({ error: 'Department code, name, and building are required.' });
    return;
  }
  try {
    const r = db
      .prepare('INSERT INTO departments (code, name, hod_name, building, intake_capacity) VALUES (?, ?, ?, ?, ?)')
      .run(code, name, hodName, building, intakeCapacity);
    logAudit(req, actor, 'CREATE_DEPARTMENT', 'DEPARTMENT', code, `Added department ${code} — ${name}`);
    res.status(201).json({ id: r.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'Department code already exists.' });
  }
});

apiRouter.post('/admin/subjects', requireAuth, requireRole('ADMIN', 'HOD'), (req: Request, res: Response) => {
  const actor = req.authUser!;
  const code = cleanText(req.body?.code, 20).toUpperCase();
  const name = cleanText(req.body?.name, 150);
  const departmentId = actor.role === 'HOD' ? actor.departmentId! : Number(req.body?.departmentId);
  const semester = Number(req.body?.semester);
  const credits = Number(req.body?.credits || 4);
  const facultyUserId = req.body?.facultyUserId ? Number(req.body.facultyUserId) : null;

  if (!code || !name || !departmentId || !semester) {
    res.status(400).json({ error: 'Subject code, name, department, and semester are required.' });
    return;
  }

  try {
    const r = db
      .prepare('INSERT INTO subjects (code, name, department_id, semester, credits, faculty_user_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(code, name, departmentId, semester, credits, facultyUserId);
    logAudit(req, actor, 'CREATE_SUBJECT', 'SUBJECT', code, `Added subject ${code} — ${name}`);
    res.status(201).json({ id: r.lastInsertRowid });
  } catch {
    res.status(409).json({ error: 'Subject code already exists.' });
  }
});

apiRouter.put('/admin/configs', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
  const actor = req.authUser!;
  const key = cleanText(req.body?.configKey, 80).toUpperCase();
  const value = cleanText(req.body?.configValue, 250);
  if (!key || !value) {
    res.status(400).json({ error: 'Config key and value are required.' });
    return;
  }
  const r = db
    .prepare("UPDATE system_configs SET config_value = ?, updated_at = datetime('now') WHERE config_key = ?")
    .run(value, key);
  if (r.changes === 0) {
    res.status(404).json({ error: 'Configuration key not found.' });
    return;
  }
  logAudit(req, actor, 'UPDATE_SYSTEM_CONFIG', 'CONFIG', key, `Updated ${key} to "${value}"`);
  res.json({ ok: true });
});
