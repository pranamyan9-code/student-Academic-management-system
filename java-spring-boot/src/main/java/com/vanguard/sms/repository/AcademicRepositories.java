package com.vanguard.sms.repository;

import com.vanguard.sms.entity.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AcademicRepositories {
    interface AttendanceRepository extends JpaRepository<AttendanceRecord, Long> {
        List<AttendanceRecord> findByStudentIdOrderByAttendanceDateDesc(Long studentId);
    }

    interface ExamMarkRepository extends JpaRepository<ExamMark, Long> {
        List<ExamMark> findByStudentIdAndPublishedTrue(Long studentId);
        List<ExamMark> findByStudentId(Long studentId);
    }

    interface ExamScheduleRepository extends JpaRepository<ExamSchedule, Long> {
        List<ExamSchedule> findByDepartmentIdAndSemesterOrderByExamDateAsc(Long deptId, Integer semester);
    }

    interface LibraryBookRepository extends JpaRepository<LibraryBook, Long> {
        List<LibraryBook> findByTitleContainingIgnoreCaseOrAuthorContainingIgnoreCase(String title, String author);
    }

    interface LibraryTransactionRepository extends JpaRepository<LibraryTransaction, Long> {
        List<LibraryTransaction> findByStudentIdOrderByIssueDateDesc(Long studentId);
        List<LibraryTransaction> findByStatusOrderByDueDateAsc(String status);
    }

    interface FeeAccountRepository extends JpaRepository<FeeAccount, Long> {
        List<FeeAccount> findByStudentIdOrderBySemesterDesc(Long studentId);
        List<FeeAccount> findByStatusOrderByDueDateAsc(String status);
    }

    interface FeePaymentRepository extends JpaRepository<FeePayment, Long> {
        List<FeePayment> findByStudentIdOrderByPaidAtDesc(Long studentId);
    }

    interface AnnouncementRepository extends JpaRepository<Announcement, Long> {
        List<Announcement> findTop20ByOrderByCreatedAtDesc();
    }

    interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
        List<AuditLog> findTop100ByOrderByCreatedAtDesc();
    }
}
