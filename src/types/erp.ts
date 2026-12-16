export type UserRole =
  | 'PRINCIPAL'
  | 'HOD'
  | 'FACULTY'
  | 'STUDENT'
  | 'LIBRARY'
  | 'ACCOUNTS'
  | 'EXAMINATION'
  | 'ADMIN';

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

export interface PortalMetadata {
  role: UserRole;
  title: string;
  subtitle: string;
  pathSlug: string;
  demoUsername: string;
  demoPassword: string;
  scopeSummary: string;
}

export const ROLE_PORTALS: PortalMetadata[] = [
  {
    role: 'PRINCIPAL',
    title: 'Principal Portal',
    subtitle: 'Executive Institution Governance',
    pathSlug: 'principal',
    demoUsername: 'principal',
    demoPassword: 'Principal@2026',
    scopeSummary: 'College-wide analytics, departments, faculty, exam pass rates, fees, and announcements.',
  },
  {
    role: 'HOD',
    title: 'HOD Portal',
    subtitle: 'Department Academic Leadership',
    pathSlug: 'hod',
    demoUsername: 'hod.cse',
    demoPassword: 'Hod@2026',
    scopeSummary: 'Department students, faculty roster, subject performance, and timetable scheduling.',
  },
  {
    role: 'FACULTY',
    title: 'Faculty Portal',
    subtitle: 'Instruction & Assessment',
    pathSlug: 'faculty',
    demoUsername: 'faculty.sharma',
    demoPassword: 'Faculty@2026',
    scopeSummary: 'Assigned classes, daily attendance marking, internal marks, assignments, and messages.',
  },
  {
    role: 'STUDENT',
    title: 'Student Portal',
    subtitle: 'Academic Self-Service',
    pathSlug: 'student',
    demoUsername: 'student.aarav',
    demoPassword: 'Student@2026',
    scopeSummary: 'Profile, attendance register, timetable, published results, assignments, and fee receipts.',
  },
  {
    role: 'LIBRARY',
    title: 'Library Portal',
    subtitle: 'Circulation & Catalog Control',
    pathSlug: 'library',
    demoUsername: 'librarian',
    demoPassword: 'Library@2026',
    scopeSummary: 'Book inventory, student book issue/return, overdue tracking, and fine collection.',
  },
  {
    role: 'ACCOUNTS',
    title: 'Accounts Portal',
    subtitle: 'Tuition Ledger & Receipts',
    pathSlug: 'accounts',
    demoUsername: 'accounts',
    demoPassword: 'Accounts@2026',
    scopeSummary: 'Semester fee ledgers, payment collection, pending dues, receipts, and financial reports.',
  },
  {
    role: 'EXAMINATION',
    title: 'Examination Portal',
    subtitle: 'Controller of Examinations',
    pathSlug: 'examination',
    demoUsername: 'examcell',
    demoPassword: 'Exam@2026',
    scopeSummary: 'Exam schedules, internal/external marks, GPA grade computation, and report cards.',
  },
  {
    role: 'ADMIN',
    title: 'Admin Portal',
    subtitle: 'System & Security Administration',
    pathSlug: 'admin',
    demoUsername: 'sysadmin',
    demoPassword: 'Admin@2026',
    scopeSummary: 'User accounts, role assignments, departments, subjects, system settings, and audit logs.',
  },
];

export interface Department {
  id: number;
  code: string;
  name: string;
  hod_name: string;
  building: string;
  intake_capacity: number;
  student_count?: number;
  faculty_count?: number;
  subject_count?: number;
}

export interface Announcement {
  id: number;
  title: string;
  message: string;
  target_role: string;
  department_id: number | null;
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  created_at: string;
  author_name: string;
  author_role: string;
  dept_code: string | null;
}
