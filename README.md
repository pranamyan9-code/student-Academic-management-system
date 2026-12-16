# Vanguard Academic ERP — Student Management System

A multi-role College Student Management System featuring 8 isolated role portals (**Principal, HOD, Faculty, Student, Library, Accounts, Examination Department, and Admin**), BCrypt password hashing, role-based access control, CSRF protection, audit logging, and PDF/Excel report generation.

## Architecture Included

1. **Java Spring Boot + MySQL + Thymeleaf Project (`/java-spring-boot/`)**
   - Java 17+, Spring Boot 3.3.5, Spring Security 6 (`BCryptPasswordEncoder`, CSRF, role-scoped `SecurityFilterChain`), Spring Data JPA / Hibernate, MySQL 8, Thymeleaf, OpenPDF, and Apache POI.
2. **Live Full-Stack Web Preview (Root `/server.ts` + `/src/`)**
   - Express + SQLite (`better-sqlite3`) + BCrypt + CSRF + React + Tailwind CSS running on port `3000` for immediate live testing inside Node.js environments.

---

## Demo Portal Credentials

| Portal Role | Username | Password |
| :--- | :--- | :--- |
| **Principal** | `principal` | `Principal@2026` |
| **HOD (CSE)** | `hod.cse` | `Hod@2026` |
| **Faculty** | `faculty.sharma` | `Faculty@2026` |
| **Student** | `student.aarav` | `Student@2026` |
| **Library** | `librarian` | `Library@2026` |
| **Accounts** | `accounts` | `Accounts@2026` |
| **Examination** | `examcell` | `Exam@2026` |
| **Admin** | `sysadmin` | `Admin@2026` |

---

## Running the Java Spring Boot + MySQL Application Locally

### 1. Start MySQL 8
```bash
cd java-spring-boot
export DB_NAME=vanguard_sms
export DB_USER=vanguard
export DB_PASSWORD=your_secure_password
export MYSQL_ROOT_PASSWORD=your_root_password
docker compose up -d
```

Or initialize an existing MySQL 8 instance with `java-spring-boot/src/main/resources/schema.sql`.

### 2. Configure Environment Variables & Run Maven
```bash
export DB_HOST=localhost
export DB_PORT=3306
export DB_NAME=vanguard_sms
export DB_USER=vanguard
export DB_PASSWORD=your_secure_password
mvn spring-boot:run
```
Open `http://localhost:8080/portals` in your browser.

---

## Running the Live Preview Server (Node.js + SQLite)
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.
