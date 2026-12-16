import React, { useCallback, useEffect, useState } from 'react';
import { Award, Calendar, ClipboardCheck, Download, FileSpreadsheet, Search } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import {
  downloadExcelWorkbook,
  downloadPdfTableReport,
  downloadStudentReportCardPdf,
} from '../../lib/exportReports';
import type { Announcement, AuthUser, Department } from '../../types/erp';
import { ErpShell, type NavItem } from '../ErpShell';
import { KpiMetric, SectionHeader, SimpleBarChart, StatusText } from '../ui/ErpPrimitives';
import { SharedDirectoryPanel, type StudentRow } from './SharedDirectoryPanel';

interface ExamOverviewResponse {
  schedules: Array<{
    id: number;
    exam_name: string;
    dept_code: string;
    semester: number;
    subject_code: string;
    subject_name: string;
    exam_date: string;
    start_time: string;
    end_time: string;
    room_number: string;
    exam_type: string;
    status: string;
  }>;
  marksLedger: Array<{
    id: number;
    student_id: number;
    roll_number: string;
    student_name: string;
    dept_code: string;
    subject_id: number;
    subject_code: string;
    subject_name: string;
    semester: number;
    credits: number;
    internal_marks: number;
    external_marks: number;
    total_marks: number;
    grade: string;
    grade_points: number;
    result_status: string;
    published: number;
  }>;
  gradeDistribution: Array<{ grade: string; count: number }>;
  subjects: Array<{ id: number; code: string; name: string; dept_code: string; semester: number }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'marks', label: 'Marks & Grade Ledger', icon: ClipboardCheck },
  { id: 'schedules', label: 'Exam Schedules', icon: Calendar },
  { id: 'reportcards', label: 'Report Cards', icon: Award },
];

export function ExaminationDashboard({
  user,
  announcements,
  onLogout,
}: {
  user: AuthUser;
  announcements: Announcement[];
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState('marks');
  const [data, setData] = useState<ExamOverviewResponse | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [banner, setBanner] = useState('');

  // Marks entry form
  const [markStudentId, setMarkStudentId] = useState('');
  const [markSubjectId, setMarkSubjectId] = useState('');
  const [internalVal, setInternalVal] = useState('34');
  const [externalVal, setExternalVal] = useState('48');

  // Schedule form
  const [examName, setExamName] = useState('End-Semester Theory Dec 2026');
  const [schedSubjectId, setSchedSubjectId] = useState('');
  const [examDate, setExamDate] = useState('2027-01-04');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('12:30');
  const [roomNo, setRoomNo] = useState('Hall A-103');

  const loadData = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (deptFilter) qs.set('departmentId', deptFilter);
    const [examRes, deptRes, stRes] = await Promise.all([
      apiRequest<ExamOverviewResponse>(`/examination/overview?${qs.toString()}`),
      apiRequest<{ departments: Department[] }>('/directory/departments'),
      apiRequest<{ students: StudentRow[] }>('/directory/students?page=1&pageSize=50'),
    ]);
    setData(examRes);
    setDepartments(deptRes.departments);
    setStudents(stRes.students);
    if (stRes.students.length > 0 && !markStudentId) setMarkStudentId(String(stRes.students[0].id));
    if (examRes.subjects.length > 0 && !markSubjectId) setMarkSubjectId(String(examRes.subjects[0].id));
    if (examRes.subjects.length > 0 && !schedSubjectId) setSchedSubjectId(String(examRes.subjects[0].id));
  }, [search, deptFilter, markStudentId, markSubjectId, schedSubjectId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ total: number; grade: string; resultStatus: string }>('/examination/marks', {
      method: 'POST',
      body: JSON.stringify({
        studentId: Number(markStudentId),
        subjectId: Number(markSubjectId),
        internalMarks: Number(internalVal),
        externalMarks: Number(externalVal),
        published: true,
      }),
    });
    setBanner(`Marks recorded & published: Total ${res.total}/100 · Grade ${res.grade} (${res.resultStatus}).`);
    await loadData();
  };

  const handlePublishSemester = async (publish: boolean) => {
    const res = await apiRequest<{ updated: number }>('/examination/publish', {
      method: 'POST',
      body: JSON.stringify({ semester: 5, publish }),
    });
    setBanner(`${publish ? 'Published' : 'Unpublished'} ${res.updated} Semester 5 result records.`);
    await loadData();
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/examination/schedules', {
      method: 'POST',
      body: JSON.stringify({
        examName,
        subjectId: Number(schedSubjectId),
        examDate,
        startTime,
        endTime,
        roomNumber: roomNo,
        examType: 'END_SEMESTER',
      }),
    });
    setBanner('Examination schedule slot added.');
    await loadData();
  };

  const handleUpdateScheduleStatus = async (id: number, status: string) => {
    await apiRequest(`/examination/schedules/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    await loadData();
  };

  const handleDownloadReportCard = async (studentId: number) => {
    const res = await apiRequest<{
      student: {
        roll_number: string;
        full_name: string;
        dept_name: string;
        dept_code: string;
        semester: number;
        batch_year: number;
        cgpa: number;
      };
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
      }>;
    }>(`/examination/report-card/${studentId}`);
    downloadStudentReportCardPdf(res.student, res.marks);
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
        <div className="p-8 text-sm text-slate-500">Loading Examination Department Console...</div>
      </ErpShell>
    );
  }

  const passedCount = data.marksLedger.filter((m) => m.result_status === 'PASS').length;
  const passPct = data.marksLedger.length > 0 ? Math.round((passedCount / data.marksLedger.length) * 1000) / 10 : 0;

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
        {banner ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex justify-between">
            <span>{banner}</span>
            <button type="button" onClick={() => setBanner('')} className="underline">
              Dismiss
            </button>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiMetric label="Scheduled Exams" value={data.schedules.length} />
          <KpiMetric label="Evaluated Records" value={data.marksLedger.length} />
          <KpiMetric label="Overall Pass Rate" value={`${passPct}%`} tone="success" />
          <KpiMetric
            label="Published Results"
            value={data.marksLedger.filter((m) => m.published === 1).length}
            subtext="Visible on student portals"
          />
        </div>

        {activeTab === 'marks' && (
          <div className="space-y-6">
            <SectionHeader
              title="Marks Entry, Automatic Grade Computation & Publishing"
              actions={
                <>
                  <button
                    type="button"
                    onClick={() => handlePublishSemester(true)}
                    className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                  >
                    Publish Sem 5 Results
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadExcelWorkbook('Examination_Marks_Ledger.xlsx', 'Marks', data.marksLedger)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadPdfTableReport(
                        'Examination_Results_Ledger.pdf',
                        'Examination Results Register',
                        'Official Grade & Marks Ledger',
                        ['Roll No', 'Student', 'Course', 'Internal', 'External', 'Total', 'Grade', 'Status'],
                        data.marksLedger.map((m) => [
                          m.roll_number,
                          m.student_name,
                          m.subject_code,
                          m.internal_marks,
                          m.external_marks,
                          m.total_marks,
                          m.grade,
                          m.result_status,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>PDF</span>
                  </button>
                </>
              }
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">Enter / Update Student Marks</h3>
                  <form onSubmit={handleSaveMarks} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Student</label>
                      <select
                        value={markStudentId}
                        onChange={(e) => setMarkStudentId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {students.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.roll_number} — {s.full_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
                      <select
                        value={markSubjectId}
                        onChange={(e) => setMarkSubjectId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {data.subjects.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {sub.code} — {sub.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Internal (0–40)</label>
                        <input
                          type="number"
                          min={0}
                          max={40}
                          value={internalVal}
                          onChange={(e) => setInternalVal(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">External (0–60)</label>
                        <input
                          type="number"
                          min={0}
                          max={60}
                          value={externalVal}
                          onChange={(e) => setExternalVal(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                    >
                      Calculate Grade &amp; Save
                    </button>
                  </form>
                </div>

                <SimpleBarChart
                  title="Grade Distribution"
                  items={data.gradeDistribution.map((g) => ({
                    label: `Grade ${g.grade}`,
                    value: g.count,
                  }))}
                />
              </div>

              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-wrap gap-3">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search student or subject code..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <select
                    value={deptFilter}
                    onChange={(e) => setDeptFilter(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Student</th>
                        <th className="px-4 py-3 font-semibold">Course</th>
                        <th className="px-4 py-3 font-semibold text-right">Int</th>
                        <th className="px-4 py-3 font-semibold text-right">Ext</th>
                        <th className="px-4 py-3 font-semibold text-right">Total</th>
                        <th className="px-4 py-3 font-semibold text-center">Grade</th>
                        <th className="px-4 py-3 font-semibold">Result</th>
                        <th className="px-4 py-3 font-semibold text-right">Report Card</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.marksLedger.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{m.student_name}</div>
                            <div className="font-mono text-[11px] text-slate-500">{m.roll_number}</div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono font-semibold text-blue-900">{m.subject_code}</span> · {m.dept_code}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{m.internal_marks}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{m.external_marks}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">{m.total_marks}</td>
                          <td className="px-4 py-3 text-center font-mono font-bold text-slate-900">{m.grade}</td>
                          <td className="px-4 py-3">
                            <StatusText status={m.result_status} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDownloadReportCard(m.student_id)}
                              className="text-blue-800 hover:underline font-semibold"
                            >
                              PDF
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'schedules' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 h-fit">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Schedule Examination</h3>
              <form onSubmit={handleCreateSchedule} className="space-y-3">
                <input
                  type="text"
                  required
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={schedSubjectId}
                  onChange={(e) => setSchedSubjectId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {data.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} — {sub.name} ({sub.dept_code})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={roomNo}
                  onChange={(e) => setRoomNo(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                >
                  Add Exam Slot
                </button>
              </form>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Examination Timetable</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
                      <th className="px-4 py-3 font-semibold">Course</th>
                      <th className="px-4 py-3 font-semibold">Room</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Update</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.schedules.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-mono font-semibold text-slate-900">{s.exam_date}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {s.start_time} – {s.end_time}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono font-semibold text-blue-900">{s.subject_code}</span> ·{' '}
                          {s.subject_name} ({s.dept_code})
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-700">{s.room_number}</td>
                        <td className="px-4 py-3">
                          <StatusText status={s.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <select
                            value={s.status}
                            onChange={(e) => handleUpdateScheduleStatus(s.id, e.target.value)}
                            className="px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="SCHEDULED">SCHEDULED</option>
                            <option value="COMPLETED">COMPLETED</option>
                            <option value="POSTPONED">POSTPONED</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'reportcards' && (
          <SharedDirectoryPanel
            departments={departments}
            onSelectStudentForReportCard={(studentId) => void handleDownloadReportCard(studentId)}
          />
        )}
      </div>
    </ErpShell>
  );
}
