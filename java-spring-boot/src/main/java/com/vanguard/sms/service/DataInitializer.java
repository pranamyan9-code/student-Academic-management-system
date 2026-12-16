package com.vanguard.sms.service;

import com.vanguard.sms.entity.*;
import com.vanguard.sms.repository.*;
import com.vanguard.sms.repository.AcademicRepositories.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.LocalDate;

@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final DepartmentRepository departmentRepo;
    private final UserRepository userRepo;
    private final StudentRepository studentRepo;
    private final SubjectRepository subjectRepo;
    private final LibraryBookRepository bookRepo;
    private final FeeAccountRepository feeAccountRepo;
    private final AnnouncementRepository announcementRepo;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepo.count() > 0) return;

        Department cse = saveDept("CSE", "Computer Science & Engineering", "Dr. Arvind Krishnan", "Turing Block");
        Department ece = saveDept("ECE", "Electronics & Communication", "Dr. Meenakshi Iyer", "Maxwell Wing");

        saveUser("principal", "principal@vanguard.edu", "Principal@2026", "Dr. Vikramaditya Sen", Role.PRINCIPAL, null);
        saveUser("hod.cse", "hod.cse@vanguard.edu", "Hod@2026", "Dr. Arvind Krishnan", Role.HOD, cse);
        User faculty1 = saveUser("faculty.sharma", "ananya.sharma@vanguard.edu", "Faculty@2026", "Prof. Ananya Sharma", Role.FACULTY, cse);
        User studentUser1 = saveUser("student.aarav", "aarav.patel@student.vanguard.edu", "Student@2026", "Aarav Patel", Role.STUDENT, cse);
        saveUser("librarian", "library@vanguard.edu", "Library@2026", "Sunita Kulkarni", Role.LIBRARY, null);
        saveUser("accounts", "accounts@vanguard.edu", "Accounts@2026", "Rameshwar Joshi", Role.ACCOUNTS, null);
        saveUser("examcell", "exam@vanguard.edu", "Exam@2026", "Dr. Nandini Bose", Role.EXAMINATION, null);
        saveUser("sysadmin", "admin@vanguard.edu", "Admin@2026", "Siddharth Malhotra", Role.ADMIN, null);

        Student s1 = new Student();
        s1.setUser(studentUser1);
        s1.setRollNumber("VIT2024CSE001");
        s1.setFullName("Aarav Patel");
        s1.setEmail("aarav.patel@student.vanguard.edu");
        s1.setPhone("+91-98200-20001");
        s1.setDepartment(cse);
        s1.setSemester(5);
        s1.setBatchYear(2024);
        s1.setGuardianName("Rajesh Patel");
        s1.setCgpa(8.92);
        studentRepo.save(s1);

        Subject subJava = new Subject();
        subJava.setCode("CS501");
        subJava.setName("Enterprise Java & Spring Boot");
        subJava.setDepartment(cse);
        subJava.setSemester(5);
        subJava.setFaculty(faculty1);
        subjectRepo.save(subJava);

        LibraryBook b1 = new LibraryBook();
        b1.setIsbn("978-0134685991");
        b1.setTitle("Effective Java (3rd Edition)");
        b1.setAuthor("Joshua Bloch");
        b1.setCategory("Software Engineering");
        b1.setShelfLocation("CS-A-04");
        b1.setTotalCopies(8);
        b1.setAvailableCopies(7);
        bookRepo.save(b1);

        FeeAccount fa = new FeeAccount();
        fa.setStudent(s1);
        fa.setAcademicYear("2026-27");
        fa.setSemester(5);
        fa.setTotalAmount(new BigDecimal("95500.00"));
        fa.setPaidAmount(new BigDecimal("95500.00"));
        fa.setPendingAmount(BigDecimal.ZERO);
        fa.setDueDate(LocalDate.of(2026, 11, 30));
        fa.setStatus("PAID");
        feeAccountRepo.save(fa);

        Announcement ann = new Announcement();
        ann.setTitle("End-Semester Examination Schedule Published");
        ann.setMessage("All Semester 5 theory examinations begin December 28, 2026.");
        ann.setTargetRole("ALL");
        ann.setPriority("IMPORTANT");
        announcementRepo.save(ann);
    }

    private Department saveDept(String code, String name, String hod, String building) {
        Department d = new Department();
        d.setCode(code);
        d.setName(name);
        d.setHodName(hod);
        d.setBuilding(building);
        return departmentRepo.save(d);
    }

    private User saveUser(String username, String email, String rawPass, String fullName, Role role, Department dept) {
        User u = new User();
        u.setUsername(username);
        u.setEmail(email);
        u.setPasswordHash(passwordEncoder.encode(rawPass));
        u.setFullName(fullName);
        u.setRole(role);
        u.setDepartment(dept);
        return userRepo.save(u);
    }
}
