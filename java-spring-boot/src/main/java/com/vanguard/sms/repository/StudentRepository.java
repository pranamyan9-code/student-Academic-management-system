package com.vanguard.sms.repository;

import com.vanguard.sms.entity.Student;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface StudentRepository extends JpaRepository<Student, Long> {
    Optional<Student> findByUserId(Long userId);
    Optional<Student> findByRollNumberIgnoreCase(String rollNumber);
    List<Student> findByDepartmentIdAndSemester(Long departmentId, Integer semester);

    @Query("""
        SELECT s FROM Student s
        WHERE (:deptId IS NULL OR s.department.id = :deptId)
          AND (:search IS NULL OR LOWER(s.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(s.rollNumber) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY s.rollNumber ASC
        """)
    Page<Student> searchStudents(@Param("deptId") Long deptId, @Param("search") String search, Pageable pageable);
}
