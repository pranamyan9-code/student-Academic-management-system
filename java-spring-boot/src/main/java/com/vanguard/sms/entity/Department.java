package com.vanguard.sms.entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "departments")
@Getter
@Setter
@NoArgsConstructor
public class Department {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Column(nullable = false, unique = true, length = 16)
    private String code;

    @NotBlank
    @Column(nullable = false, length = 140)
    private String name;

    @Column(name = "hod_name", length = 120)
    private String hodName;

    @NotBlank
    @Column(nullable = false, length = 120)
    private String building;

    @Column(name = "intake_capacity", nullable = false)
    private Integer intakeCapacity = 120;
}
