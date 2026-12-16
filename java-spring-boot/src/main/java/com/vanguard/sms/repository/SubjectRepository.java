package com.vanguard.sms.repository;

import com.vanguard.sms.entity.Subject;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SubjectRepository extends JpaRepository<Subject, Long> {
    List<Subject> findByFacultyId(Long facultyId);
    List<Subject> findByDepartmentId(Long departmentId);
}
