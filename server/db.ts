import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';

const dbPath = path.resolve(process.env.SQLITE_PATH || './data/vanguard_sms.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      hod_name TEXT,
      building TEXT NOT NULL,
      intake_capacity INTEGER NOT NULL DEFAULT 120,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('PRINCIPAL','HOD','FACULTY','STUDENT','LIBRARY','ACCOUNTS','EXAMINATION','ADMIN')),
      department_id INTEGER REFERENCES departments(id),
      phone TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED','INACTIVE')),
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS faculty_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      employee_code TEXT NOT NULL UNIQUE,
      department_id INTEGER NOT NULL REFERENCES departments(id),
      designation TEXT NOT NULL,
      qualification TEXT NOT NULL,
      specialization TEXT NOT NULL,
      joining_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE SET NULL,
      roll_number TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      department_id INTEGER NOT NULL REFERENCES departments(id),
      semester INTEGER NOT NULL CHECK(semester BETWEEN 1 AND 8),
      section TEXT NOT NULL DEFAULT 'A',
      batch_year INTEGER NOT NULL,
      guardian_name TEXT NOT NULL,
      guardian_phone TEXT NOT NULL,
      address TEXT NOT NULL,
      cgpa REAL NOT NULL DEFAULT 0.0,
      academic_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(academic_status IN ('ACTIVE','PROBATION','GRADUATED','SUSPENDED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      department_id INTEGER NOT NULL REFERENCES departments(id),
      semester INTEGER NOT NULL,
      credits INTEGER NOT NULL DEFAULT 4,
      faculty_user_id INTEGER REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS timetable (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      department_id INTEGER NOT NULL REFERENCES departments(id),
      semester INTEGER NOT NULL,
      section TEXT NOT NULL DEFAULT 'A',
      day_of_week TEXT NOT NULL CHECK(day_of_week IN ('MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY')),
      time_slot TEXT NOT NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      faculty_user_id INTEGER NOT NULL REFERENCES users(id),
      room_number TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      attendance_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('PRESENT','ABSENT','LATE')),
      marked_by INTEGER REFERENCES users(id),
      remarks TEXT,
      UNIQUE(student_id, subject_id, attendance_date)
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      faculty_user_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      due_date TEXT NOT NULL,
      max_marks INTEGER NOT NULL DEFAULT 20,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assignment_submissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      submission_text TEXT NOT NULL,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      marks_awarded INTEGER,
      feedback TEXT,
      status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK(status IN ('SUBMITTED','GRADED')),
      UNIQUE(assignment_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS exam_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      exam_name TEXT NOT NULL,
      department_id INTEGER NOT NULL REFERENCES departments(id),
      semester INTEGER NOT NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      exam_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      room_number TEXT NOT NULL,
      exam_type TEXT NOT NULL CHECK(exam_type IN ('MIDTERM','END_SEMESTER','PRACTICAL','SUPPLEMENTARY')),
      status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK(status IN ('SCHEDULED','COMPLETED','POSTPONED'))
    );

    CREATE TABLE IF NOT EXISTS exam_marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      internal_marks REAL NOT NULL DEFAULT 0 CHECK(internal_marks BETWEEN 0 AND 40),
      external_marks REAL NOT NULL DEFAULT 0 CHECK(external_marks BETWEEN 0 AND 60),
      total_marks REAL NOT NULL DEFAULT 0,
      grade TEXT NOT NULL DEFAULT 'F',
      grade_points REAL NOT NULL DEFAULT 0.0,
      result_status TEXT NOT NULL DEFAULT 'PENDING' CHECK(result_status IN ('PASS','FAIL','PENDING')),
      published INTEGER NOT NULL DEFAULT 0,
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, subject_id, semester)
    );

    CREATE TABLE IF NOT EXISTS library_books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      isbn TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      category TEXT NOT NULL,
      department_id INTEGER REFERENCES departments(id),
      shelf_location TEXT NOT NULL,
      total_copies INTEGER NOT NULL DEFAULT 1,
      available_copies INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS library_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      issue_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      return_date TEXT,
      fine_amount REAL NOT NULL DEFAULT 0.0,
      fine_paid INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ISSUED' CHECK(status IN ('ISSUED','RETURNED','OVERDUE')),
      processed_by INTEGER REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS fee_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      academic_year TEXT NOT NULL,
      semester INTEGER NOT NULL,
      tuition_fee REAL NOT NULL DEFAULT 0,
      hostel_library_fee REAL NOT NULL DEFAULT 0,
      exam_fee REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      pending_amount REAL NOT NULL DEFAULT 0,
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PAID','PARTIAL','PENDING','OVERDUE')),
      UNIQUE(student_id, semester, academic_year)
    );

    CREATE TABLE IF NOT EXISTS fee_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fee_account_id INTEGER NOT NULL REFERENCES fee_accounts(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      receipt_number TEXT NOT NULL UNIQUE,
      amount REAL NOT NULL,
      payment_mode TEXT NOT NULL CHECK(payment_mode IN ('UPI','NET_BANKING','CARD','BANK_CHALLAN','CASH')),
      transaction_ref TEXT NOT NULL,
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      collected_by INTEGER REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      target_role TEXT NOT NULL DEFAULT 'ALL',
      department_id INTEGER REFERENCES departments(id),
      priority TEXT NOT NULL DEFAULT 'NORMAL' CHECK(priority IN ('NORMAL','IMPORTANT','URGENT')),
      created_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS faculty_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_user_id INTEGER NOT NULL REFERENCES users(id),
      department_id INTEGER REFERENCES departments(id),
      semester INTEGER,
      subject_line TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_configs (
      config_key TEXT PRIMARY KEY,
      config_value TEXT NOT NULL,
      description TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      username TEXT NOT NULL,
      role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details TEXT NOT NULL,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const userCount = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  if (userCount === 0) {
    seedInitialData();
  }
}

export function calculateGrade(totalMarks: number): { grade: string; points: number; status: 'PASS' | 'FAIL' } {
  if (totalMarks >= 90) return { grade: 'O', points: 10.0, status: 'PASS' };
  if (totalMarks >= 80) return { grade: 'A+', points: 9.0, status: 'PASS' };
  if (totalMarks >= 70) return { grade: 'A', points: 8.0, status: 'PASS' };
  if (totalMarks >= 60) return { grade: 'B+', points: 7.0, status: 'PASS' };
  if (totalMarks >= 50) return { grade: 'B', points: 6.0, status: 'PASS' };
  if (totalMarks >= 40) return { grade: 'C', points: 5.0, status: 'PASS' };
  return { grade: 'F', points: 0.0, status: 'FAIL' };
}

function seedInitialData(): void {
  const hash = (pw: string) => bcrypt.hashSync(pw, 10);

  const tx = db.transaction(() => {
    // 1. Departments
    const insertDept = db.prepare(`INSERT INTO departments (code, name, hod_name, building, intake_capacity) VALUES (?, ?, ?, ?, ?)`);
    const cseId = insertDept.run('CSE', 'Computer Science & Engineering', 'Dr. Arvind Krishnan', 'Turing Academic Block', 180).lastInsertRowid as number;
    const eceId = insertDept.run('ECE', 'Electronics & Communication Engineering', 'Dr. Meenakshi Iyer', 'Maxwell Engineering Wing', 120).lastInsertRowid as number;
    const mechId = insertDept.run('MECH', 'Mechanical Engineering', 'Dr. Rajeshwar Rao', 'Newton Applied Hall', 120).lastInsertRowid as number;
    const mbaId = insertDept.run('MBA', 'School of Management Studies', 'Dr. Kavita Deshmukh', 'Executive Atrium', 60).lastInsertRowid as number;

    // 2. Users (One dedicated demo account per portal role + extra faculty & students)
    const insertUser = db.prepare(`
      INSERT INTO users (username, email, password_hash, full_name, role, department_id, phone, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    `);

    const principalId = insertUser.run('principal', 'principal@vanguard.edu', hash('Principal@2026'), 'Dr. Vikramaditya Sen', 'PRINCIPAL', null, '+91-98100-10001').lastInsertRowid as number;
    const hodCseId = insertUser.run('hod.cse', 'hod.cse@vanguard.edu', hash('Hod@2026'), 'Dr. Arvind Krishnan', 'HOD', cseId, '+91-98100-10002').lastInsertRowid as number;
    const hodEceId = insertUser.run('hod.ece', 'hod.ece@vanguard.edu', hash('Hod@2026'), 'Dr. Meenakshi Iyer', 'HOD', eceId, '+91-98100-10003').lastInsertRowid as number;
    const faculty1Id = insertUser.run('faculty.sharma', 'ananya.sharma@vanguard.edu', hash('Faculty@2026'), 'Prof. Ananya Sharma', 'FACULTY', cseId, '+91-98100-10004').lastInsertRowid as number;
    const faculty2Id = insertUser.run('faculty.verma', 'rohit.verma@vanguard.edu', hash('Faculty@2026'), 'Prof. Rohit Verma', 'FACULTY', cseId, '+91-98100-10005').lastInsertRowid as number;
    const faculty3Id = insertUser.run('faculty.menon', 'suresh.menon@vanguard.edu', hash('Faculty@2026'), 'Dr. Suresh Menon', 'FACULTY', eceId, '+91-98100-10006').lastInsertRowid as number;

    const studentUser1Id = insertUser.run('student.aarav', 'aarav.patel@student.vanguard.edu', hash('Student@2026'), 'Aarav Patel', 'STUDENT', cseId, '+91-98200-20001').lastInsertRowid as number;
    const studentUser2Id = insertUser.run('student.diya', 'diya.nair@student.vanguard.edu', hash('Student@2026'), 'Diya Nair', 'STUDENT', cseId, '+91-98200-20002').lastInsertRowid as number;
    const studentUser3Id = insertUser.run('student.kabir', 'kabir.singh@student.vanguard.edu', hash('Student@2026'), 'Kabir Singh', 'STUDENT', eceId, '+91-98200-20003').lastInsertRowid as number;

    const librarianId = insertUser.run('librarian', 'library@vanguard.edu', hash('Library@2026'), 'Sunita Kulkarni', 'LIBRARY', null, '+91-98100-10007').lastInsertRowid as number;
    const accountsId = insertUser.run('accounts', 'accounts@vanguard.edu', hash('Accounts@2026'), 'Rameshwar Joshi', 'ACCOUNTS', null, '+91-98100-10008').lastInsertRowid as number;
    const examId = insertUser.run('examcell', 'exam@vanguard.edu', hash('Exam@2026'), 'Dr. Nandini Bose', 'EXAMINATION', null, '+91-98100-10009').lastInsertRowid as number;
    const adminId = insertUser.run('sysadmin', 'admin@vanguard.edu', hash('Admin@2026'), 'Siddharth Malhotra', 'ADMIN', null, '+91-98100-10010').lastInsertRowid as number;

    // 3. Faculty Profiles
    const insertFaculty = db.prepare(`
      INSERT INTO faculty_profiles (user_id, employee_code, department_id, designation, qualification, specialization, joining_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertFaculty.run(hodCseId, 'FAC-CSE-001', cseId, 'Professor & HOD', 'Ph.D. (IIT Bombay)', 'Distributed Systems', '2014-07-01');
    insertFaculty.run(hodEceId, 'FAC-ECE-001', eceId, 'Professor & HOD', 'Ph.D. (IISc Bangalore)', 'VLSI & Embedded Systems', '2015-08-10');
    insertFaculty.run(faculty1Id, 'FAC-CSE-014', cseId, 'Associate Professor', 'M.Tech, Ph.D.', 'Database Systems & Spring Cloud', '2019-01-15');
    insertFaculty.run(faculty2Id, 'FAC-CSE-019', cseId, 'Assistant Professor', 'M.Tech (NIT Trichy)', 'Algorithms & Machine Learning', '2021-06-20');
    insertFaculty.run(faculty3Id, 'FAC-ECE-011', eceId, 'Associate Professor', 'Ph.D. (IIT Madras)', 'Signal Processing', '2018-03-12');

    // 4. Students (10 realistic records across departments)
    const insertStudent = db.prepare(`
      INSERT INTO students (user_id, roll_number, full_name, email, phone, department_id, semester, section, batch_year, guardian_name, guardian_phone, address, cgpa, academic_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const s1 = insertStudent.run(studentUser1Id, 'VIT2024CSE001', 'Aarav Patel', 'aarav.patel@student.vanguard.edu', '+91-98200-20001', cseId, 5, 'A', 2024, 'Rajesh Patel', '+91-98200-11001', '42 Indiranagar, Bengaluru', 8.92, 'ACTIVE').lastInsertRowid as number;
    const s2 = insertStudent.run(studentUser2Id, 'VIT2024CSE002', 'Diya Nair', 'diya.nair@student.vanguard.edu', '+91-98200-20002', cseId, 5, 'A', 2024, 'Mohan Nair', '+91-98200-11002', '18 Koramangala 4th Block, Bengaluru', 9.25, 'ACTIVE').lastInsertRowid as number;
    const s3 = insertStudent.run(studentUser3Id, 'VIT2024ECE001', 'Kabir Singh', 'kabir.singh@student.vanguard.edu', '+91-98200-20003', eceId, 5, 'A', 2024, 'Harpreet Singh', '+91-98200-11003', '91 Sector 14, Gurugram', 8.15, 'ACTIVE').lastInsertRowid as number;
    const s4 = insertStudent.run(null, 'VIT2024CSE003', 'Ishita Chatterjee', 'ishita.c@student.vanguard.edu', '+91-98200-20004', cseId, 5, 'A', 2024, 'Subhash Chatterjee', '+91-98200-11004', '14 Salt Lake, Kolkata', 8.70, 'ACTIVE').lastInsertRowid as number;
    const s5 = insertStudent.run(null, 'VIT2024CSE004', 'Rohan Kulkarni', 'rohan.k@student.vanguard.edu', '+91-98200-20005', cseId, 5, 'A', 2024, 'Prakash Kulkarni', '+91-98200-11005', '7 Kothrud, Pune', 7.65, 'ACTIVE').lastInsertRowid as number;
    const s6 = insertStudent.run(null, 'VIT2023CSE012', 'Meera Krishnan', 'meera.k@student.vanguard.edu', '+91-98200-20006', cseId, 7, 'B', 2023, 'Srinivas Krishnan', '+91-98200-11006', '22 Adyar, Chennai', 9.40, 'ACTIVE').lastInsertRowid as number;
    const s7 = insertStudent.run(null, 'VIT2024ECE002', 'Aditya Verma', 'aditya.v@student.vanguard.edu', '+91-98200-20007', eceId, 5, 'A', 2024, 'Vinod Verma', '+91-98200-11007', '55 Gomti Nagar, Lucknow', 7.20, 'ACTIVE').lastInsertRowid as number;
    const s8 = insertStudent.run(null, 'VIT2024MECH001', 'Siddharth Rao', 'siddharth.r@student.vanguard.edu', '+91-98200-20008', mechId, 3, 'A', 2025, 'Nagesh Rao', '+91-98200-11008', '11 Jubilee Hills, Hyderabad', 8.05, 'ACTIVE').lastInsertRowid as number;
    const s9 = insertStudent.run(null, 'VIT2025MBA001', 'Neha Agarwal', 'neha.a@student.vanguard.edu', '+91-98200-20009', mbaId, 3, 'A', 2025, 'Deepak Agarwal', '+91-98200-11009', '88 Civil Lines, Jaipur', 8.85, 'ACTIVE').lastInsertRowid as number;
    const s10 = insertStudent.run(null, 'VIT2024CSE005', 'Vikram Deshpande', 'vikram.d@student.vanguard.edu', '+91-98200-20010', cseId, 5, 'A', 2024, 'Sanjay Deshpande', '+91-98200-11010', '33 Shivajinagar, Pune', 6.45, 'PROBATION').lastInsertRowid as number;

    // 5. Subjects
    const insertSubject = db.prepare(`INSERT INTO subjects (code, name, department_id, semester, credits, faculty_user_id) VALUES (?, ?, ?, ?, ?, ?)`);
    const subJava = insertSubject.run('CS501', 'Enterprise Java & Spring Boot', cseId, 5, 4, faculty1Id).lastInsertRowid as number;
    const subDbms = insertSubject.run('CS502', 'Database Management Systems', cseId, 5, 4, faculty1Id).lastInsertRowid as number;
    const subAlgo = insertSubject.run('CS503', 'Design & Analysis of Algorithms', cseId, 5, 4, faculty2Id).lastInsertRowid as number;
    const subAi = insertSubject.run('CS701', 'Applied Machine Learning', cseId, 7, 4, faculty2Id).lastInsertRowid as number;
    const subVlsi = insertSubject.run('EC501', 'Digital VLSI Design', eceId, 5, 4, faculty3Id).lastInsertRowid as number;
    const subThermo = insertSubject.run('ME301', 'Applied Thermodynamics', mechId, 3, 4, hodCseId).lastInsertRowid as number;

    // 6. Timetable
    const insertTt = db.prepare(`INSERT INTO timetable (department_id, semester, section, day_of_week, time_slot, subject_id, faculty_user_id, room_number) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    insertTt.run(cseId, 5, 'A', 'MONDAY', '09:00 - 10:00', subJava, faculty1Id, 'TB-301');
    insertTt.run(cseId, 5, 'A', 'MONDAY', '10:15 - 11:15', subDbms, faculty1Id, 'TB-301');
    insertTt.run(cseId, 5, 'A', 'TUESDAY', '09:00 - 10:00', subAlgo, faculty2Id, 'TB-304');
    insertTt.run(cseId, 5, 'A', 'WEDNESDAY', '11:30 - 12:30', subJava, faculty1Id, 'Lab-202');
    insertTt.run(cseId, 5, 'A', 'THURSDAY', '10:15 - 11:15', subDbms, faculty1Id, 'TB-301');
    insertTt.run(cseId, 5, 'A', 'FRIDAY', '14:00 - 15:00', subAlgo, faculty2Id, 'TB-304');
    insertTt.run(eceId, 5, 'A', 'MONDAY', '09:00 - 10:00', subVlsi, faculty3Id, 'MW-201');
    insertTt.run(eceId, 5, 'A', 'WEDNESDAY', '10:15 - 11:15', subVlsi, faculty3Id, 'MW-201');

    // 7. Attendance (last 5 academic days for CSE Sem 5)
    const insertAtt = db.prepare(`INSERT INTO attendance (student_id, subject_id, attendance_date, status, marked_by, remarks) VALUES (?, ?, ?, ?, ?, ?)`);
    const dates = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14', '2026-12-15'];
    const cse5Students = [s1, s2, s4, s5, s10];
    dates.forEach((d, di) => {
      cse5Students.forEach((stId, si) => {
        const statusJava = (si === 4 && di % 2 === 0) ? 'ABSENT' : (si === 3 && di === 2 ? 'LATE' : 'PRESENT');
        const statusDbms = (si === 4 && di >= 3) ? 'ABSENT' : 'PRESENT';
        insertAtt.run(stId, subJava, d, statusJava, faculty1Id, statusJava === 'ABSENT' ? 'Uninformed absence' : null);
        insertAtt.run(stId, subDbms, d, statusDbms, faculty1Id, null);
        insertAtt.run(stId, subAlgo, d, (si === 2 && di === 1) ? 'ABSENT' : 'PRESENT', faculty2Id, null);
      });
    });
    // ECE attendance
    dates.forEach((d, di) => {
      insertAtt.run(s3, subVlsi, d, di === 3 ? 'ABSENT' : 'PRESENT', faculty3Id, null);
      insertAtt.run(s7, subVlsi, d, di % 2 === 0 ? 'PRESENT' : 'ABSENT', faculty3Id, null);
    });

    // 8. Assignments & Submissions
    const insertAssign = db.prepare(`INSERT INTO assignments (subject_id, faculty_user_id, title, description, due_date, max_marks) VALUES (?, ?, ?, ?, ?, ?)`);
    const a1 = insertAssign.run(subJava, faculty1Id, 'Spring Boot REST API & JPA Mapping', 'Design and implement normalized JPA entities with Spring Data repositories and DTO validation.', '2026-12-22', 20).lastInsertRowid as number;
    const a2 = insertAssign.run(subDbms, faculty1Id, 'B+ Tree Indexing & Query Optimization', 'Analyze EXPLAIN plans for multi-table joins and submit SQL tuning report.', '2026-12-24', 20).lastInsertRowid as number;
    const a3 = insertAssign.run(subAlgo, faculty2Id, 'Dynamic Programming Lab Sheet', 'Implement Knapsack, Edit Distance, and Matrix Chain Multiplication with complexity proofs.', '2026-12-20', 25).lastInsertRowid as number;

    const insertSub = db.prepare(`INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, marks_awarded, feedback, status) VALUES (?, ?, ?, ?, ?, ?)`);
    insertSub.run(a1, s1, 'GitHub PR #42 — Implemented Student, Course, Enrollment entities with @OneToMany and Bean Validation.', 19, 'Clean architecture and proper transaction boundaries.', 'GRADED');
    insertSub.run(a1, s2, 'Submitted full Maven project archive with unit tests and Swagger docs.', null, null, 'SUBMITTED');
    insertSub.run(a3, s1, 'Completed all 3 DP problems in Java with memoization tables.', 23, 'Well structured complexity proofs.', 'GRADED');

    // 9. Exam Schedules & Marks
    const insertExam = db.prepare(`INSERT INTO exam_schedules (exam_name, department_id, semester, subject_id, exam_date, start_time, end_time, room_number, exam_type, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    insertExam.run('End-Semester Theory Dec 2026', cseId, 5, subJava, '2026-12-28', '09:30', '12:30', 'Hall A-101', 'END_SEMESTER', 'SCHEDULED');
    insertExam.run('End-Semester Theory Dec 2026', cseId, 5, subDbms, '2026-12-30', '09:30', '12:30', 'Hall A-102', 'END_SEMESTER', 'SCHEDULED');
    insertExam.run('End-Semester Theory Dec 2026', cseId, 5, subAlgo, '2027-01-02', '09:30', '12:30', 'Hall A-101', 'END_SEMESTER', 'SCHEDULED');
    insertExam.run('End-Semester Theory Dec 2026', eceId, 5, subVlsi, '2026-12-29', '09:30', '12:30', 'Hall B-201', 'END_SEMESTER', 'SCHEDULED');

    const insertMarks = db.prepare(`
      INSERT INTO exam_marks (student_id, subject_id, semester, internal_marks, external_marks, total_marks, grade, grade_points, result_status, published, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const seedMark = (stId: number, subId: number, sem: number, intl: number, ext: number, pub: number) => {
      const total = intl + ext;
      const g = calculateGrade(total);
      insertMarks.run(stId, subId, sem, intl, ext, total, g.grade, g.points, g.status, pub, examId);
    };
    seedMark(s1, subJava, 5, 36, 52, 1);
    seedMark(s1, subDbms, 5, 35, 49, 1);
    seedMark(s1, subAlgo, 5, 34, 48, 1);
    seedMark(s2, subJava, 5, 38, 55, 1);
    seedMark(s2, subDbms, 5, 37, 54, 1);
    seedMark(s2, subAlgo, 5, 36, 51, 1);
    seedMark(s4, subJava, 5, 34, 47, 1);
    seedMark(s5, subJava, 5, 28, 41, 1);
    seedMark(s10, subJava, 5, 18, 19, 1);
    seedMark(s3, subVlsi, 5, 33, 46, 1);
    seedMark(s7, subVlsi, 5, 27, 38, 0);

    // 10. Library Books & Transactions
    const insertBook = db.prepare(`INSERT INTO library_books (isbn, title, author, category, department_id, shelf_location, total_copies, available_copies) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    const b1 = insertBook.run('978-0134685991', 'Effective Java (3rd Edition)', 'Joshua Bloch', 'Software Engineering', cseId, 'CS-A-04', 8, 6).lastInsertRowid as number;
    const b2 = insertBook.run('978-1617294945', 'Spring in Action (6th Edition)', 'Craig Walls', 'Enterprise Java', cseId, 'CS-B-11', 6, 5).lastInsertRowid as number;
    const b3 = insertBook.run('978-0262046305', 'Introduction to Algorithms (CLRS)', 'Cormen, Leiserson, Rivest, Stein', 'Algorithms', cseId, 'CS-A-01', 10, 9).lastInsertRowid as number;
    const b4 = insertBook.run('978-0133970777', 'Fundamentals of Database Systems', 'Elmasri & Navathe', 'Databases', cseId, 'CS-C-02', 5, 4).lastInsertRowid as number;
    const b5 = insertBook.run('978-0073380650', 'CMOS VLSI Design', 'Neil Weste & David Harris', 'VLSI', eceId, 'EC-A-03', 4, 4).lastInsertRowid as number;

    const insertLibTx = db.prepare(`INSERT INTO library_transactions (book_id, student_id, issue_date, due_date, return_date, fine_amount, fine_paid, status, processed_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    insertLibTx.run(b1, s1, '2026-12-05', '2026-12-19', null, 0, 0, 'ISSUED', librarianId);
    insertLibTx.run(b1, s2, '2026-12-08', '2026-12-22', null, 0, 0, 'ISSUED', librarianId);
    insertLibTx.run(b2, s5, '2026-11-20', '2026-12-04', null, 120, 0, 'OVERDUE', librarianId);
    insertLibTx.run(b3, s10, '2026-11-15', '2026-11-29', null, 170, 0, 'OVERDUE', librarianId);
    insertLibTx.run(b4, s4, '2026-12-01', '2026-12-15', '2026-12-14', 0, 1, 'RETURNED', librarianId);

    // 11. Fee Accounts & Payments
    const insertFee = db.prepare(`
      INSERT INTO fee_accounts (student_id, academic_year, semester, tuition_fee, hostel_library_fee, exam_fee, total_amount, paid_amount, pending_amount, due_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const f1 = insertFee.run(s1, '2026-27', 5, 75000, 18000, 2500, 95500, 95500, 0, '2026-11-30', 'PAID').lastInsertRowid as number;
    const f2 = insertFee.run(s2, '2026-27', 5, 75000, 18000, 2500, 95500, 60000, 35500, '2026-12-20', 'PARTIAL').lastInsertRowid as number;
    const f3 = insertFee.run(s3, '2026-27', 5, 72000, 18000, 2500, 92500, 92500, 0, '2026-11-30', 'PAID').lastInsertRowid as number;
    const f4 = insertFee.run(s4, '2026-27', 5, 75000, 0, 2500, 77500, 77500, 0, '2026-11-30', 'PAID').lastInsertRowid as number;
    const f5 = insertFee.run(s5, '2026-27', 5, 75000, 18000, 2500, 95500, 0, 95500, '2026-12-10', 'OVERDUE').lastInsertRowid as number;
    const f6 = insertFee.run(s10, '2026-27', 5, 75000, 0, 2500, 77500, 40000, 37500, '2026-12-20', 'PARTIAL').lastInsertRowid as number;

    const insertPay = db.prepare(`INSERT INTO fee_payments (fee_account_id, student_id, receipt_number, amount, payment_mode, transaction_ref, paid_at, collected_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    insertPay.run(f1, s1, 'RCP-2026-1001', 95500, 'NET_BANKING', 'HDFC99281726', '2026-11-18 10:24:00', accountsId);
    insertPay.run(f2, s2, 'RCP-2026-1002', 60000, 'UPI', 'UPI66291834', '2026-11-22 14:15:00', accountsId);
    insertPay.run(f3, s3, 'RCP-2026-1003', 92500, 'CARD', 'VISA88412093', '2026-11-19 11:05:00', accountsId);
    insertPay.run(f4, s4, 'RCP-2026-1004', 77500, 'UPI', 'UPI77123984', '2026-11-25 16:40:00', accountsId);
    insertPay.run(f6, s10, 'RCP-2026-1005', 40000, 'BANK_CHALLAN', 'CHLN551920', '2026-12-01 09:50:00', accountsId);

    // 12. Announcements
    const insertAnn = db.prepare(`INSERT INTO announcements (title, message, target_role, department_id, priority, created_by) VALUES (?, ?, ?, ?, ?, ?)`);
    insertAnn.run('End-Semester Examination Schedule Published', 'All B.Tech Semester 5 & 7 theory examinations commence December 28, 2026. Hall tickets require fee clearance.', 'ALL', null, 'IMPORTANT', principalId);
    insertAnn.run('NAAC Accreditation Audit Preparation', 'Department HODs are requested to finalize internal assessment records and attendance registers by December 21.', 'HOD', null, 'URGENT', principalId);
    insertAnn.run('Library Winter Return & Fine Amnesty Window', 'Overdue textbooks returned before December 23 will be processed at standard per-day rates.', 'STUDENT', null, 'NORMAL', librarianId);
    insertAnn.run('CSE Project Review Phase II', 'Final-year and Semester 5 Spring Boot project demos will be evaluated in Lab-202 next Monday.', 'FACULTY', cseId, 'IMPORTANT', hodCseId);

    // 13. Faculty Messages
    const insertMsg = db.prepare(`INSERT INTO faculty_messages (sender_user_id, department_id, semester, subject_line, body) VALUES (?, ?, ?, ?, ?)`);
    insertMsg.run(faculty1Id, cseId, 5, 'Lab Evaluation Rubric for CS501', 'Please ensure your Spring Boot REST controllers include Bean Validation annotations and proper HTTP status codes.');

    // 14. System Configs
    const insertCfg = db.prepare(`INSERT INTO system_configs (config_key, config_value, description) VALUES (?, ?, ?)`);
    insertCfg.run('INSTITUTION_NAME', 'Vanguard Institute of Technology', 'Official institution name shown on portals and PDF report cards');
    insertCfg.run('ACADEMIC_YEAR', '2026-2027', 'Active academic session across all departments');
    insertCfg.run('MIN_ATTENDANCE_PERCENT', '75', 'Minimum attendance percentage required for End-Semester exam eligibility');
    insertCfg.run('LIBRARY_DAILY_FINE_INR', '10', 'Daily overdue fine rate in INR per book');
    insertCfg.run('MAX_BOOK_ISSUE_DAYS', '14', 'Standard loan duration in days for issued library books');
    insertCfg.run('EXAM_PASS_PERCENTAGE', '40', 'Minimum aggregate percentage required to pass a course');

    // 15. Initial Audit Logs
    const insertLog = db.prepare(`INSERT INTO audit_logs (user_id, username, role, action, entity_type, entity_id, details, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    insertLog.run(adminId, 'sysadmin', 'ADMIN', 'SYSTEM_BOOTSTRAP', 'SYSTEM', '1', 'Initialized relational database, BCrypt role accounts, and academic baseline for 2026-2027', '127.0.0.1');
    insertLog.run(examId, 'examcell', 'EXAMINATION', 'PUBLISH_RESULTS', 'EXAM_MARKS', 'CS501', 'Published Semester 5 CS501 examination results', '127.0.0.1');
    insertLog.run(accountsId, 'accounts', 'ACCOUNTS', 'COLLECT_PAYMENT', 'FEE_PAYMENT', 'RCP-2026-1001', 'Recorded payment of ₹95,500 for VIT2024CSE001', '127.0.0.1');
  });

  tx();
}
