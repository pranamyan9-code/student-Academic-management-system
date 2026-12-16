package com.vanguard.sms.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "exam_marks", uniqueConstraints = @UniqueConstraint(columnNames = {"student_id", "subject_id", "semester"}))
@Getter
@Setter
@NoArgsConstructor
public class ExamMark {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "subject_id", nullable = false)
    private Subject subject;

    @Column(nullable = false)
    private Integer semester;

    @Column(name = "internal_marks", nullable = false)
    private Double internalMarks = 0.0;

    @Column(name = "external_marks", nullable = false)
    private Double externalMarks = 0.0;

    @Column(name = "total_marks", nullable = false)
    private Double totalMarks = 0.0;

    @Column(nullable = false, length = 4)
    private String grade = "F";

    @Column(name = "grade_points", nullable = false)
    private Double gradePoints = 0.0;

    @Column(name = "result_status", nullable = false, length = 15)
    private String resultStatus = "PENDING";

    @Column(nullable = false)
    private Boolean published = false;
}
