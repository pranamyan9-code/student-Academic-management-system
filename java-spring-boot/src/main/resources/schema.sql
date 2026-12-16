-- MySQL 8 Schema for Vanguard Student Management System
CREATE DATABASE IF NOT EXISTS vanguard_sms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE vanguard_sms;

CREATE TABLE IF NOT EXISTS departments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(16) NOT NULL UNIQUE,
    name VARCHAR(140) NOT NULL,
    hod_name VARCHAR(120),
    building VARCHAR(120) NOT NULL,
    intake_capacity INT NOT NULL DEFAULT 120,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(60) NOT NULL UNIQUE,
    email VARCHAR(120) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    role ENUM('PRINCIPAL','HOD','FACULTY','STUDENT','LIBRARY','ACCOUNTS','EXAMINATION','ADMIN') NOT NULL,
    department_id BIGINT NULL,
    phone VARCHAR(30),
    status ENUM('ACTIVE','SUSPENDED','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    last_login_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_dept FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS students (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNIQUE NULL,
    roll_number VARCHAR(40) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    phone VARCHAR(30) NOT NULL,
    department_id BIGINT NOT NULL,
    semester INT NOT NULL,
    section VARCHAR(10) NOT NULL DEFAULT 'A',
    batch_year INT NOT NULL,
    guardian_name VARCHAR(120),
    cgpa DECIMAL(4,2) NOT NULL DEFAULT 0.00,
    academic_status ENUM('ACTIVE','PROBATION','GRADUATED','SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(id),
    CONSTRAINT fk_students_dept FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS subjects (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    department_id BIGINT NOT NULL,
    semester INT NOT NULL,
    credits INT NOT NULL DEFAULT 4,
    faculty_user_id BIGINT NULL,
    CONSTRAINT fk_subjects_dept FOREIGN KEY (department_id) REFERENCES departments(id),
    CONSTRAINT fk_subjects_faculty FOREIGN KEY (faculty_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS attendance_records (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    attendance_date DATE NOT NULL,
    status ENUM('PRESENT','ABSENT','LATE') NOT NULL,
    marked_by BIGINT NULL,
    remarks VARCHAR(255),
    UNIQUE KEY uq_att_day (student_id, subject_id, attendance_date),
    CONSTRAINT fk_att_student FOREIGN KEY (student_id) REFERENCES students(id),
    CONSTRAINT fk_att_subject FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE IF NOT EXISTS exam_schedules (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    exam_name VARCHAR(160) NOT NULL,
    department_id BIGINT NOT NULL,
    semester INT NOT NULL,
    subject_id BIGINT NOT NULL,
    exam_date DATE NOT NULL,
    start_time VARCHAR(20) NOT NULL,
    end_time VARCHAR(20) NOT NULL,
    room_number VARCHAR(40) NOT NULL,
    status ENUM('SCHEDULED','COMPLETED','POSTPONED') NOT NULL DEFAULT 'SCHEDULED',
    CONSTRAINT fk_es_dept FOREIGN KEY (department_id) REFERENCES departments(id),
    CONSTRAINT fk_es_sub FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE IF NOT EXISTS exam_marks (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT NOT NULL,
    subject_id BIGINT NOT NULL,
    semester INT NOT NULL,
    internal_marks DOUBLE NOT NULL DEFAULT 0,
    external_marks DOUBLE NOT NULL DEFAULT 0,
    total_marks DOUBLE NOT NULL DEFAULT 0,
    grade VARCHAR(4) NOT NULL DEFAULT 'F',
    grade_points DOUBLE NOT NULL DEFAULT 0,
    result_status ENUM('PASS','FAIL','PENDING') NOT NULL DEFAULT 'PENDING',
    published BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE KEY uq_marks (student_id, subject_id, semester),
    CONSTRAINT fk_em_student FOREIGN KEY (student_id) REFERENCES students(id),
    CONSTRAINT fk_em_subject FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE IF NOT EXISTS library_books (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    isbn VARCHAR(40) NOT NULL UNIQUE,
    title VARCHAR(180) NOT NULL,
    author VARCHAR(120) NOT NULL,
    category VARCHAR(80) NOT NULL,
    shelf_location VARCHAR(40) NOT NULL,
    total_copies INT NOT NULL DEFAULT 1,
    available_copies INT NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS library_transactions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    book_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    return_date DATE NULL,
    fine_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    fine_paid BOOLEAN NOT NULL DEFAULT FALSE,
    status ENUM('ISSUED','RETURNED','OVERDUE') NOT NULL DEFAULT 'ISSUED',
    CONSTRAINT fk_lt_book FOREIGN KEY (book_id) REFERENCES library_books(id),
    CONSTRAINT fk_lt_student FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE IF NOT EXISTS fee_accounts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT NOT NULL,
    academic_year VARCHAR(20) NOT NULL,
    semester INT NOT NULL,
    total_amount DECIMAL(12,2) NOT NULL,
    paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    pending_amount DECIMAL(12,2) NOT NULL,
    due_date DATE NOT NULL,
    status ENUM('PAID','PARTIAL','PENDING','OVERDUE') NOT NULL DEFAULT 'PENDING',
    CONSTRAINT fk_fa_student FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE IF NOT EXISTS fee_payments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    fee_account_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    receipt_number VARCHAR(50) NOT NULL UNIQUE,
    amount DECIMAL(12,2) NOT NULL,
    payment_mode VARCHAR(30) NOT NULL,
    transaction_ref VARCHAR(80) NOT NULL,
    paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_fp_account FOREIGN KEY (fee_account_id) REFERENCES fee_accounts(id),
    CONSTRAINT fk_fp_student FOREIGN KEY (student_id) REFERENCES students(id)
);

CREATE TABLE IF NOT EXISTS announcements (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(160) NOT NULL,
    message TEXT NOT NULL,
    target_role VARCHAR(30) NOT NULL DEFAULT 'ALL',
    priority ENUM('NORMAL','IMPORTANT','URGENT') NOT NULL DEFAULT 'NORMAL',
    created_by BIGINT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(60) NOT NULL,
    role VARCHAR(30) NOT NULL,
    action VARCHAR(80) NOT NULL,
    details VARCHAR(500) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
