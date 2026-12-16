package com.vanguard.sms.controller;

import com.vanguard.sms.entity.*;
import com.vanguard.sms.repository.*;
import com.vanguard.sms.repository.AcademicRepositories.*;
import com.vanguard.sms.service.GradeCalculationService;
import com.vanguard.sms.service.ReportExportService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Controller
@RequiredArgsConstructor
public class DashboardController {

    private final UserRepository userRepo;
    private final DepartmentRepository deptRepo;
    private final StudentRepository studentRepo;
    private final SubjectRepository subjectRepo;
    private final AttendanceRepository attendanceRepo;
    private final ExamMarkRepository examMarkRepo;
    private final ExamScheduleRepository examScheduleRepo;
    private final LibraryBookRepository bookRepo;
    private final LibraryTransactionRepository libTxRepo;
    private final FeeAccountRepository feeAccountRepo;
    private final FeePaymentRepository feePaymentRepo;
    private final AnnouncementRepository announcementRepo;
    private final AuditLogRepository auditLogRepo;
    private final GradeCalculationService gradeService;
    private final ReportExportService reportExportService;
    private final PasswordEncoder passwordEncoder;

    @GetMapping("/dashboard/principal")
    @PreAuthorize("hasRole('PRINCIPAL')")
    public String principalDashboard(Model model) {
        model.addAttribute("studentCount", studentRepo.count());
        model.addAttribute("departmentCount", deptRepo.count());
        model.addAttribute("departments", deptRepo.findAll());
        model.addAttribute("announcements", announcementRepo.findTop20ByOrderByCreatedAtDesc());
        model.addAttribute("auditLogs", auditLogRepo.findTop100ByOrderByCreatedAtDesc());
        return "dashboard/principal";
    }

    @GetMapping("/dashboard/hod")
    @PreAuthorize("hasAnyRole('HOD','PRINCIPAL','ADMIN')")
    public String hodDashboard(Authentication auth, Model model) {
        User current = userRepo.findByUsernameIgnoreCase(auth.getName()).orElseThrow();
        Long deptId = current.getDepartment() != null ? current.getDepartment().getId() : 1L;
        model.addAttribute("students", studentRepo.searchStudents(deptId, null, PageRequest.of(0, 20)).getContent());
        model.addAttribute("subjects", subjectRepo.findByDepartmentId(deptId));
        return "dashboard/hod";
    }

    @GetMapping("/dashboard/faculty")
    @PreAuthorize("hasAnyRole('FACULTY','HOD','ADMIN')")
    public String facultyDashboard(Authentication auth, Model model) {
        User current = userRepo.findByUsernameIgnoreCase(auth.getName()).orElseThrow();
        model.addAttribute("subjects", subjectRepo.findByFacultyId(current.getId()));
        model.addAttribute("students", studentRepo.findAll());
        return "dashboard/faculty";
    }

    @PostMapping("/dashboard/faculty/attendance")
    @PreAuthorize("hasAnyRole('FACULTY','HOD','ADMIN')")
    public String markAttendance(@RequestParam Long studentId, @RequestParam Long subjectId, @RequestParam String status) {
        AttendanceRecord rec = new AttendanceRecord();
        rec.setStudent(studentRepo.findById(studentId).orElseThrow());
        rec.setSubject(subjectRepo.findById(subjectId).orElseThrow());
        rec.setAttendanceDate(LocalDate.now());
        rec.setStatus(status);
        attendanceRepo.save(rec);
        return "redirect:/dashboard/faculty?saved=true";
    }

    @GetMapping("/dashboard/student")
    @PreAuthorize("hasRole('STUDENT')")
    public String studentDashboard(Authentication auth, Model model) {
        User current = userRepo.findByUsernameIgnoreCase(auth.getName()).orElseThrow();
        Student student = studentRepo.findByUserId(current.getId()).orElseThrow();
        model.addAttribute("student", student);
        model.addAttribute("attendance", attendanceRepo.findByStudentIdOrderByAttendanceDateDesc(student.getId()));
        model.addAttribute("results", examMarkRepo.findByStudentIdAndPublishedTrue(student.getId()));
        model.addAttribute("fees", feeAccountRepo.findByStudentIdOrderBySemesterDesc(student.getId()));
        model.addAttribute("loans", libTxRepo.findByStudentIdOrderByIssueDateDesc(student.getId()));
        model.addAttribute("announcements", announcementRepo.findTop20ByOrderByCreatedAtDesc());
        return "dashboard/student";
    }

    @GetMapping("/dashboard/library")
    @PreAuthorize("hasAnyRole('LIBRARY','ADMIN')")
    public String libraryDashboard(Model model) {
        model.addAttribute("books", bookRepo.findAll());
        model.addAttribute("transactions", libTxRepo.findAll());
        model.addAttribute("students", studentRepo.findAll());
        return "dashboard/library";
    }

    @PostMapping("/dashboard/library/issue")
    @PreAuthorize("hasAnyRole('LIBRARY','ADMIN')")
    public String issueBook(@RequestParam Long bookId, @RequestParam Long studentId) {
        LibraryBook book = bookRepo.findById(bookId).orElseThrow();
        if (book.getAvailableCopies() > 0) {
            book.setAvailableCopies(book.getAvailableCopies() - 1);
            bookRepo.save(book);
            LibraryTransaction tx = new LibraryTransaction();
            tx.setBook(book);
            tx.setStudent(studentRepo.findById(studentId).orElseThrow());
            tx.setIssueDate(LocalDate.now());
            tx.setDueDate(LocalDate.now().plusDays(14));
            tx.setStatus("ISSUED");
            libTxRepo.save(tx);
        }
        return "redirect:/dashboard/library";
    }

    @GetMapping("/dashboard/accounts")
    @PreAuthorize("hasAnyRole('ACCOUNTS','ADMIN')")
    public String accountsDashboard(Model model) {
        model.addAttribute("feeAccounts", feeAccountRepo.findAll());
        model.addAttribute("payments", feePaymentRepo.findAll());
        return "dashboard/accounts";
    }

    @PostMapping("/dashboard/accounts/pay")
    @PreAuthorize("hasAnyRole('ACCOUNTS','ADMIN')")
    public String collectFee(@RequestParam Long feeAccountId, @RequestParam BigDecimal amount, @RequestParam String mode) {
        FeeAccount fa = feeAccountRepo.findById(feeAccountId).orElseThrow();
        fa.setPaidAmount(fa.getPaidAmount().add(amount));
        fa.setPendingAmount(fa.getTotalAmount().subtract(fa.getPaidAmount()).max(BigDecimal.ZERO));
        fa.setStatus(fa.getPendingAmount().compareTo(BigDecimal.ZERO) == 0 ? "PAID" : "PARTIAL");
        feeAccountRepo.save(fa);

        FeePayment fp = new FeePayment();
        fp.setFeeAccount(fa);
        fp.setStudent(fa.getStudent());
        fp.setReceiptNumber("RCP-" + System.currentTimeMillis());
        fp.setAmount(amount);
        fp.setPaymentMode(mode);
        fp.setTransactionRef("REF-" + System.currentTimeMillis());
        feePaymentRepo.save(fp);
        return "redirect:/dashboard/accounts";
    }

    @GetMapping("/dashboard/examination")
    @PreAuthorize("hasAnyRole('EXAMINATION','ADMIN')")
    public String examinationDashboard(Model model) {
        model.addAttribute("marks", examMarkRepo.findAll());
        model.addAttribute("schedules", examScheduleRepo.findAll());
        model.addAttribute("students", studentRepo.findAll());
        model.addAttribute("subjects", subjectRepo.findAll());
        return "dashboard/examination";
    }

    @PostMapping("/dashboard/examination/marks")
    @PreAuthorize("hasAnyRole('EXAMINATION','ADMIN')")
    public String saveExamMarks(@RequestParam Long studentId, @RequestParam Long subjectId,
                                @RequestParam double internalMarks, @RequestParam double externalMarks) {
        Student student = studentRepo.findById(studentId).orElseThrow();
        Subject subject = subjectRepo.findById(subjectId).orElseThrow();
        double total = internalMarks + externalMarks;
        var outcome = gradeService.evaluate(total);

        ExamMark em = new ExamMark();
        em.setStudent(student);
        em.setSubject(subject);
        em.setSemester(subject.getSemester());
        em.setInternalMarks(internalMarks);
        em.setExternalMarks(externalMarks);
        em.setTotalMarks(total);
        em.setGrade(outcome.grade());
        em.setGradePoints(outcome.points());
        em.setResultStatus(outcome.status());
        em.setPublished(true);
        examMarkRepo.save(em);
        return "redirect:/dashboard/examination";
    }

    @GetMapping("/dashboard/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public String adminDashboard(Model model) {
        model.addAttribute("users", userRepo.findAll());
        model.addAttribute("departments", deptRepo.findAll());
        model.addAttribute("auditLogs", auditLogRepo.findTop100ByOrderByCreatedAtDesc());
        return "dashboard/admin";
    }

    @PostMapping("/dashboard/admin/users")
    @PreAuthorize("hasRole('ADMIN')")
    public String createUser(@RequestParam String username, @RequestParam String email,
                             @RequestParam String fullName, @RequestParam Role role, @RequestParam String password) {
        User u = new User();
        u.setUsername(username);
        u.setEmail(email);
        u.setFullName(fullName);
        u.setRole(role);
        u.setPasswordHash(passwordEncoder.encode(password));
        userRepo.save(u);
        return "redirect:/dashboard/admin";
    }

    @GetMapping("/reports/students.pdf")
    public ResponseEntity<byte[]> exportStudentsPdf() {
        List<Student> students = studentRepo.findAll();
        byte[] pdf = reportExportService.generateStudentsPdf(students);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=students.pdf")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }

    @GetMapping("/reports/students.xlsx")
    public ResponseEntity<byte[]> exportStudentsExcel() {
        List<Student> students = studentRepo.findAll();
        byte[] xlsx = reportExportService.generateStudentsExcel(students);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=students.xlsx")
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .body(xlsx);
    }
}
