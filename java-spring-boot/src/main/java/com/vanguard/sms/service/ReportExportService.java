package com.vanguard.sms.service;

import com.lowagie.text.Document;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Paragraph;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.vanguard.sms.entity.Student;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.util.List;

@Service
public class ReportExportService {

    public byte[] generateStudentsPdf(List<Student> students) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document();
            PdfWriter.getInstance(doc, out);
            doc.open();
            doc.add(new Paragraph("Vanguard Institute of Technology — Student Registry",
                    FontFactory.getFont(FontFactory.HELVETICA_BOLD, 14)));
            doc.add(new Paragraph(" "));

            PdfPTable table = new PdfPTable(5);
            table.setWidthPercentage(100);
            table.addCell("Roll No");
            table.addCell("Full Name");
            table.addCell("Department");
            table.addCell("Semester");
            table.addCell("CGPA");

            for (Student s : students) {
                table.addCell(s.getRollNumber());
                table.addCell(s.getFullName());
                table.addCell(s.getDepartment().getCode());
                table.addCell(String.valueOf(s.getSemester()));
                table.addCell(String.format("%.2f", s.getCgpa()));
            }
            doc.add(table);
            doc.close();
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate PDF report", ex);
        }
    }

    public byte[] generateStudentsExcel(List<Student> students) {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Students");
            Row header = sheet.createRow(0);
            header.createCell(0).setCellValue("Roll Number");
            header.createCell(1).setCellValue("Full Name");
            header.createCell(2).setCellValue("Department");
            header.createCell(3).setCellValue("Semester");
            header.createCell(4).setCellValue("CGPA");
            header.createCell(5).setCellValue("Status");

            int rowIdx = 1;
            for (Student s : students) {
                Row row = sheet.createRow(rowIdx++);
                row.createCell(0).setCellValue(s.getRollNumber());
                row.createCell(1).setCellValue(s.getFullName());
                row.createCell(2).setCellValue(s.getDepartment().getCode());
                row.createCell(3).setCellValue(s.getSemester());
                row.createCell(4).setCellValue(s.getCgpa());
                row.createCell(5).setCellValue(s.getAcademicStatus());
            }
            wb.write(out);
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate Excel workbook", ex);
        }
    }
}
