package com.vanguard.sms.service;

import org.springframework.stereotype.Service;

@Service
public class GradeCalculationService {

    public record GradeOutcome(String grade, double points, String status) {}

    public GradeOutcome evaluate(double totalMarks) {
        if (totalMarks >= 90) return new GradeOutcome("O", 10.0, "PASS");
        if (totalMarks >= 80) return new GradeOutcome("A+", 9.0, "PASS");
        if (totalMarks >= 70) return new GradeOutcome("A", 8.0, "PASS");
        if (totalMarks >= 60) return new GradeOutcome("B+", 7.0, "PASS");
        if (totalMarks >= 50) return new GradeOutcome("B", 6.0, "PASS");
        if (totalMarks >= 40) return new GradeOutcome("C", 5.0, "PASS");
        return new GradeOutcome("F", 0.0, "FAIL");
    }
}
