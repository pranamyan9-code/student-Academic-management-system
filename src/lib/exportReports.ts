import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export function downloadExcelWorkbook(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number | null | undefined>[]
): void {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function downloadPdfTableReport(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text('Vanguard Institute of Technology', 14, 16);

  doc.setFontSize(12);
  doc.setTextColor(30, 58, 138);
  doc.text(title, 14, 24);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`${subtitle} · Generated ${new Date().toLocaleString()}`, 14, 30);

  autoTable(doc, {
    startY: 36,
    head: [headers],
    body: rows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 3, textColor: [15, 23, 42] },
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontStyle: 'bold' },
  });

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function downloadStudentReportCardPdf(
  student: {
    roll_number: string;
    full_name: string;
    dept_name: string;
    dept_code: string;
    semester: number;
    batch_year: number;
    cgpa: number;
  },
  marks: Array<{
    subject_code: string;
    subject_name: string;
    credits: number;
    internal_marks: number;
    external_marks: number;
    total_marks: number;
    grade: string;
    grade_points: number;
    result_status: string;
  }>
): void {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('VANGUARD INSTITUTE OF TECHNOLOGY', 14, 18);

  doc.setFontSize(11);
  doc.setTextColor(30, 58, 138);
  doc.text('OFFICIAL ACADEMIC TRANSCRIPT & GRADE REPORT', 14, 25);

  doc.setDrawColor(203, 213, 225);
  doc.line(14, 29, 196, 29);

  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Student Name: ${student.full_name}`, 14, 38);
  doc.text(`Roll Number: ${student.roll_number}`, 120, 38);
  doc.text(`Department: ${student.dept_name} (${student.dept_code})`, 14, 45);
  doc.text(`Semester: ${student.semester} · Batch ${student.batch_year}`, 120, 45);
  doc.text(`Cumulative GPA: ${Number(student.cgpa).toFixed(2)} / 10.00`, 14, 52);

  autoTable(doc, {
    startY: 60,
    head: [['Code', 'Course Title', 'Credits', 'Internal (40)', 'External (60)', 'Total (100)', 'Grade', 'Status']],
    body: marks.map((m) => [
      m.subject_code,
      m.subject_name,
      m.credits,
      m.internal_marks,
      m.external_marks,
      m.total_marks,
      m.grade,
      m.result_status,
    ]),
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 140;
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Digitally verified by Controller of Examinations · Vanguard Academic ERP', 14, finalY + 14);
  doc.save(`ReportCard_${student.roll_number}.pdf`);
}

export function downloadFeeReceiptPdf(payment: {
  receipt_number: string;
  student_name: string;
  roll_number: string;
  dept_code: string;
  semester: number;
  academic_year: string;
  amount: number;
  payment_mode: string;
  transaction_ref: string;
  paid_at: string;
}): void {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('VANGUARD INSTITUTE OF TECHNOLOGY', 14, 18);
  doc.setFontSize(11);
  doc.setTextColor(22, 163, 74);
  doc.text('OFFICIAL FEE PAYMENT RECEIPT', 14, 25);
  doc.line(14, 29, 196, 29);

  autoTable(doc, {
    startY: 36,
    head: [['Receipt Field', 'Details']],
    body: [
      ['Receipt Number', payment.receipt_number],
      ['Payment Date', payment.paid_at],
      ['Student Name', payment.student_name],
      ['Roll Number', payment.roll_number],
      ['Department & Semester', `${payment.dept_code} · Semester ${payment.semester} (${payment.academic_year})`],
      ['Amount Paid', `INR ${Number(payment.amount).toLocaleString('en-IN')}`],
      ['Payment Mode', payment.payment_mode],
      ['Transaction Reference', payment.transaction_ref],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
  });

  doc.save(`FeeReceipt_${payment.receipt_number}.pdf`);
}
