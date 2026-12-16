package com.vanguard.sms.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "students")
@Getter
@Setter
@NoArgsConstructor
public class Student {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", unique = true)
    private User user;

    @NotBlank
    @Column(name = "roll_number", nullable = false, unique = true, length = 40)
    private String rollNumber;

    @NotBlank
    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Email
    @NotBlank
    @Column(nullable = false, unique = true, length = 120)
    private String email;

    @NotBlank
    @Column(nullable = false, length = 30)
    private String phone;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "department_id", nullable = false)
    private Department department;

    @Column(nullable = false)
    private Integer semester;

    @Column(nullable = false, length = 10)
    private String section = "A";

    @Column(name = "batch_year", nullable = false)
    private Integer batchYear;

    @Column(name = "guardian_name", length = 120)
    private String guardianName;

    @Column(nullable = false)
    private Double cgpa = 0.0;

    @Column(name = "academic_status", nullable = false, length = 20)
    private String academicStatus = "ACTIVE";
}
