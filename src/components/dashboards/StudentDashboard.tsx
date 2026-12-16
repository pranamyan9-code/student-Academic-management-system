import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  User,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { downloadFeeReceiptPdf, downloadStudentReportCardPdf } from '../../lib/exportReports';
import type { Announcement, AuthUser } from '../../types/erp';
import { ErpShell, type NavItem } from '../ErpShell';
import { KpiMetric, SectionHeader, SimpleBarChart, StatusText } from '../ui/ErpPrimitives';

interface StudentOverviewResponse {
  student: {
    id: number;
    roll_number: string;
    full_name: string;
    email: string;
    phone: string;
    dept_code: string;
    dept_name: string;
    hod_name: string;
    semester: number;
    section: string;
    batch_year: number;
    guardian_name: string;
    guardian_phone: string;
    address: string;
    cgpa: number;
    academic_status: string;
  };
  attendanceBySubject: Array<{
    subject_id: number;
    code: string;
    name: string;
    total_classes: number;
    attended_classes: number;
    percentage: number;
  }>;
  recentAttendance: Array<{
    attendance_date: string;
    status: string;
    remarks: string | null;
    subject_code: string;
    subject_name: string;
  }>;
  timetable: Array<{
    id: number;
    day_of_week: string;
    time_slot: string;
    subject_code: string;
    subject_name: string;
    faculty_name: string;
    room_number: string;
  }>;
  examResults: Array<{
    id: number;
    semester: number;
    subject_code: string;
    subject_name: string;
    credits: number;
    internal_marks: number;
    external_marks: number;
    total_marks: number;
    grade: string;
    grade_points: number;
    result_status: string;
  }>;
  examSchedules: Array<{
    id: number;
    exam_name: string;
    subject_code: string;
    subject_name: string;
    exam_date: string;
    start_time: string;
    end_time: string;
    room_number: string;
    status: string;
  }>;
  assignments: Array<{
    id: number;
    subject_code: string;
    subject_name: string;
    faculty_name: string;
    title: string;
    description: string;
    due_date: string;
    max_marks: number;
    submission_id: number | null;
    submission_text: string | null;
    marks_awarded: number | null;
    feedback: string | null;
    submission_status: string | null;
  }>;
  feeAccounts: Array<{
    id: number;
    academic_year: string;
    semester: number;
    tuition_fee: number;
    hostel_library_fee: number;
    exam_fee: number;
    total_amount: number;
    paid_amount: number;
    pending_amount: number;
    due_date: string;
    status: string;
  }>;
  feePayments: Array<{
    id: number;
    receipt_number: string;
    amount: number;
    payment_mode: string;
    transaction_ref: string;
    paid_at: string;
  }>;
  libraryLoans: Array<{
    id: number;
    title: string;
    author: string;
    isbn: string;
    issue_date: string;
    due_date: string;
    return_date: string | null;
    fine_amount: number;
    status: string;
  }>;
  facultyMessages: Array<{
    id: number;
    subject_line: string;
    body: string;
    sender_name: string;
    created_at: string;
  }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Academic Overview', icon: User },
  { id: 'attendance', label: 'Attendance & Timetable', icon: Calendar },
  { id: 'results', label: 'Exams & Report Card', icon: Award },
  { id: 'assignments', label: 'Assignments', icon: ClipboardList },
  { id: 'fees', label: 'Fees & Library', icon: CreditCard },
];

export function StudentDashboard({
  user,
  announcements,
  onLogout,
}: {
  user: AuthUser;
  announcements: Announcement[];
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [data, setData] = useState<StudentOverviewResponse | null>(null);
  const [submissionDrafts, setSubmissionDrafts] = useState<Record<number, string>>({});
  const [statusMsg, setStatusMsg] = useState('');

  const loadData = useCallback(async () => {
    const res = await apiRequest<StudentOverviewResponse>('/student/overview');
    setData(res);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSubmitAssignment = async (assignmentId: number) => {
    const text = (submissionDrafts[assignmentId] || '').trim();
    if (!text) return;
    await apiRequest(`/student/assignments/${assignmentId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ submissionText: text }),
    });
    setStatusMsg('Assignment submitted successfully.');
    await loadData();
  };

  if (!data) {
    return (
      <ErpShell
        user={user}
        navItems={NAV_ITEMS}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        announcements={announcements}
        onLogout={onLogout}
      >
        <div className="p-8 text-sm text-slate-500">Loading your student portal...</div>
      </ErpShell>
    );
  }

  const totalClasses = data.attendanceBySubject.reduce((a, b) => a + b.total_classes, 0);
  const attendedClasses = data.attendanceBySubject.reduce((a, b) => a + b.attended_classes, 0);
  const overallAttendance = totalClasses > 0 ? Math.round((attendedClasses / totalClasses) * 1000) / 10 : 0;
  const totalPendingFees = data.feeAccounts.reduce((a, b) => a + b.pending_amount, 0);

  return (
    <ErpShell
      user={user}
      navItems={NAV_ITEMS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      announcements={announcements}
      onLogout={onLogout}
    >
      <div className="space-y-6">
        {statusMsg ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex justify-between">
            <span>{statusMsg}</span>
            <button type="button" onClick={() => setStatusMsg('')} className="underline">
              Dismiss
            </button>
          </div>
        ) : null}

        {activeTab === 'overview' && (
          <>
            <SectionHeader
              title={`${data.student.full_name} · ${data.student.roll_number}`}
              subtitle={`${data.student.dept_name} (${data.student.dept_code}) · Semester ${data.student.semester} · Section ${data.student.section}`}
              actions={
                <button
                  type="button"
                  onClick={() => downloadStudentReportCardPdf(data.student, data.examResults)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Report Card</span>
                </button>
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KpiMetric
                label="Cumulative GPA"
                value={Number(data.student.cgpa).toFixed(2)}
                subtext={`Status: ${data.student.academic_status}`}
                tone="success"
              />
              <KpiMetric
                label="Overall Attendance"
                value={`${overallAttendance}%`}
                subtext={`${attendedClasses} / ${totalClasses} classes attended`}
                tone={overallAttendance >= 75 ? 'success' : 'danger'}
              />
              <KpiMetric
                label="Pending Fee Balance"
                value={`₹${totalPendingFees.toLocaleString('en-IN')}`}
                tone={totalPendingFees === 0 ? 'success' : 'warning'}
              />
              <KpiMetric
                label="Pending Assignments"
                value={data.assignments.filter((a) => !a.submission_id).length}
                subtext={`${data.assignments.length} total course assignments`}
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6">
                <SimpleBarChart
                  title="Subject-Wise Attendance Progress (%)"
                  valueSuffix="%"
                  items={data.attendanceBySubject.map((s) => ({
                    label: `${s.code} — ${s.name}`,
                    value: s.percentage,
                    max: 100,
                    secondary: `${s.attended_classes}/${s.total_classes}`,
                  }))}
                />
              </div>

              <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900">Student Profile &amp; Faculty Messages</h3>
                <dl className="grid grid-cols-2 gap-3 text-xs border-b border-slate-100 pb-4">
                  <div>
                    <dt className="text-slate-500">Email</dt>
                    <dd className="font-medium text-slate-900">{data.student.email}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Phone</dt>
                    <dd className="font-mono text-slate-900">{data.student.phone}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Guardian</dt>
                    <dd className="font-medium text-slate-900">{data.student.guardian_name}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Department HOD</dt>
                    <dd className="font-medium text-slate-900">{data.student.hod_name}</dd>
                  </div>
                </dl>
                <div className="space-y-2.5">
                  <div className="text-xs font-semibold text-slate-700">Recent Faculty Notices</div>
                  {data.facultyMessages.map((m) => (
                    <div key={m.id} className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="font-semibold text-slate-900">{m.subject_line}</div>
                      <p className="text-slate-600 mt-1">{m.body}</p>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {m.sender_name} · {m.created_at.slice(0, 10)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'attendance' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Weekly Class Timetable</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Day</th>
                      <th className="px-4 py-3 font-semibold">Time</th>
                      <th className="px-4 py-3 font-semibold">Course</th>
                      <th className="px-4 py-3 font-semibold">Faculty</th>
                      <th className="px-4 py-3 font-semibold">Room</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.timetable.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-slate-900">{t.day_of_week}</td>
                        <td className="px-4 py-3 font-mono text-slate-700">{t.time_slot}</td>
                        <td className="px-4 py-3">
                          <span className="font-mono font-semibold text-blue-900">{t.subject_code}</span> · {t.subject_name}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{t.faculty_name}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">{t.room_number}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Recent Daily Attendance Log</h3>
              </div>
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {data.recentAttendance.map((r, idx) => (
                  <div key={`${r.attendance_date}-${r.subject_code}-${idx}`} className="px-4 py-3 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {r.subject_code} · {r.subject_name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">{r.attendance_date}</div>
                    </div>
                    <StatusText status={r.status} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'results' && (
          <div className="space-y-6">
            <SectionHeader
              title="Examination Schedules & Published Results"
              subtitle={`Cumulative GPA: ${Number(data.student.cgpa).toFixed(2)} / 10.00`}
              actions={
                <button
                  type="button"
                  onClick={() => downloadStudentReportCardPdf(data.student, data.examResults)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF Report Card</span>
                </button>
              }
            />

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Published Grade Sheet</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Course</th>
                      <th className="px-4 py-3 font-semibold text-right">Credits</th>
                      <th className="px-4 py-3 font-semibold text-right">Internal (40)</th>
                      <th className="px-4 py-3 font-semibold text-right">External (60)</th>
                      <th className="px-4 py-3 font-semibold text-right">Total (100)</th>
                      <th className="px-4 py-3 font-semibold text-center">Grade</th>
                      <th className="px-4 py-3 font-semibold">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.examResults.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <span className="font-mono font-semibold text-blue-900">{r.subject_code}</span> ·{' '}
                          {r.subject_name}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{r.credits}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{r.internal_marks}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{r.external_marks}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{r.total_marks}</td>
                        <td className="px-4 py-3 text-center font-mono font-bold text-slate-900">{r.grade}</td>
                        <td className="px-4 py-3">
                          <StatusText status={r.result_status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Upcoming Examination Schedule</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date</th>
                      <th className="px-4 py-3 font-semibold">Time</th>
                      <th className="px-4 py-3 font-semibold">Course</th>
                      <th className="px-4 py-3 font-semibold">Room</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.examSchedules.map((es) => (
                      <tr key={es.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-900">{es.exam_date}</td>
                        <td className="px-4 py-3 font-mono text-slate-600">
                          {es.start_time} – {es.end_time}
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono font-semibold text-blue-900">{es.subject_code}</span> ·{' '}
                          {es.subject_name}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">{es.room_number}</td>
                        <td className="px-4 py-3">
                          <StatusText status={es.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'assignments' && (
          <div className="space-y-4">
            <SectionHeader title="Course Assignments & Submissions" />
            <div className="space-y-4">
              {data.assignments.map((a) => (
                <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono text-blue-900 font-semibold">
                        {a.subject_code} · {a.subject_name} · Due {a.due_date}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 mt-0.5">{a.title}</h3>
                    </div>
                    {a.submission_status ? <StatusText status={a.submission_status} /> : <StatusText status="PENDING" />}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{a.description}</p>

                  {a.submission_status === 'GRADED' ? (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        Score: <strong>{a.marks_awarded}</strong> / {a.max_marks} · Feedback: {a.feedback}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Paste submission summary, repository URL, or solution notes..."
                        value={submissionDrafts[a.id] ?? a.submission_text ?? ''}
                        onChange={(e) => setSubmissionDrafts((prev) => ({ ...prev, [a.id]: e.target.value }))}
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitAssignment(a.id)}
                        className="px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800 whitespace-nowrap"
                      >
                        {a.submission_id ? 'Update Submission' : 'Submit Work'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'fees' && (
          <div className="space-y-6">
            <SectionHeader title="Fee Ledger, Payment Receipts & Library Loans" />
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Semester Fee Accounts</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Academic Year</th>
                      <th className="px-4 py-3 font-semibold">Semester</th>
                      <th className="px-4 py-3 font-semibold text-right">Total</th>
                      <th className="px-4 py-3 font-semibold text-right">Paid</th>
                      <th className="px-4 py-3 font-semibold text-right">Pending</th>
                      <th className="px-4 py-3 font-semibold">Due Date</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.feeAccounts.map((fa) => (
                      <tr key={fa.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono">{fa.academic_year}</td>
                        <td className="px-4 py-3 tabular-nums">Semester {fa.semester}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">
                          ₹{fa.total_amount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                          ₹{fa.paid_amount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                          ₹{fa.pending_amount.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 font-mono">{fa.due_date}</td>
                        <td className="px-4 py-3">
                          <StatusText status={fa.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Payment Receipts</h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {data.feePayments.map((p) => (
                    <div key={p.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-mono font-semibold text-slate-900">{p.receipt_number}</div>
                        <div className="text-slate-500">
                          ₹{p.amount.toLocaleString('en-IN')} · {p.payment_mode} · {p.paid_at.slice(0, 10)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          downloadFeeReceiptPdf({
                            receipt_number: p.receipt_number,
                            student_name: data.student.full_name,
                            roll_number: data.student.roll_number,
                            dept_code: data.student.dept_code,
                            semester: data.student.semester,
                            academic_year: '2026-27',
                            amount: p.amount,
                            payment_mode: p.payment_mode,
                            transaction_ref: p.transaction_ref,
                            paid_at: p.paid_at,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>PDF</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-blue-900" />
                  <h3 className="text-sm font-semibold text-slate-900">Borrowed Library Books</h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {data.libraryLoans.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">No library books currently borrowed.</div>
                  ) : (
                    data.libraryLoans.map((l) => (
                      <div key={l.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900">{l.title}</div>
                          <div className="text-slate-500">
                            {l.author} · Due {l.due_date}
                          </div>
                        </div>
                        <StatusText status={l.status} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </ErpShell>
  );
}
