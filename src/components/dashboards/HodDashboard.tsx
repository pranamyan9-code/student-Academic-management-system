import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Calendar, Download, GraduationCap, Plus, Trash2, Users } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { downloadExcelWorkbook, downloadPdfTableReport } from '../../lib/exportReports';
import type { Announcement, AuthUser, Department } from '../../types/erp';
import { ErpShell, type NavItem } from '../ErpShell';
import { KpiMetric, SectionHeader, SimpleBarChart } from '../ui/ErpPrimitives';
import { SharedDirectoryPanel } from './SharedDirectoryPanel';

interface HodOverviewResponse {
  department: Department;
  faculty: Array<{
    id: number;
    employee_code: string;
    full_name: string;
    email: string;
    designation: string;
    specialization: string;
    subject_count: number;
  }>;
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    semester: number;
    credits: number;
    faculty_name: string | null;
  }>;
  timetable: Array<{
    id: number;
    semester: number;
    section: string;
    day_of_week: string;
    time_slot: string;
    subject_code: string;
    subject_name: string;
    faculty_name: string;
    room_number: string;
  }>;
  subjectPerformance: Array<{
    code: string;
    name: string;
    semester: number;
    evaluated_count: number;
    avg_marks: number;
    pass_pct: number;
    attendance_pct: number;
  }>;
  studentsSummary: {
    total: number;
    avg_cgpa: number;
    probation_count: number;
  };
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Department Overview', icon: BarChart3 },
  { id: 'students', label: 'Department Students', icon: GraduationCap },
  { id: 'faculty', label: 'Department Faculty', icon: Users },
  { id: 'timetable', label: 'Timetable Manager', icon: Calendar },
];

export function HodDashboard({
  user,
  announcements,
  onLogout,
}: {
  user: AuthUser;
  announcements: Announcement[];
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [data, setData] = useState<HodOverviewResponse | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  const [ttSem, setTtSem] = useState('5');
  const [ttDay, setTtDay] = useState('FRIDAY');
  const [ttSlot, setTtSlot] = useState('11:30 - 12:30');
  const [ttSubjectId, setTtSubjectId] = useState('');
  const [ttRoom, setTtRoom] = useState('TB-302');
  const [ttMessage, setTtMessage] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [overview, deptRes] = await Promise.all([
        apiRequest<HodOverviewResponse>('/hod/overview'),
        apiRequest<{ departments: Department[] }>('/directory/departments'),
      ]);
      setData(overview);
      setDepartments(deptRes.departments);
      if (overview.subjects.length > 0 && !ttSubjectId) {
        setTtSubjectId(String(overview.subjects[0].id));
      }
    } finally {
      setLoading(false);
    }
  }, [ttSubjectId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddTimetable = async (e: React.FormEvent) => {
    e.preventDefault();
    setTtMessage('');
    await apiRequest('/hod/timetable', {
      method: 'POST',
      body: JSON.stringify({
        semester: Number(ttSem),
        section: 'A',
        dayOfWeek: ttDay,
        timeSlot: ttSlot,
        subjectId: Number(ttSubjectId),
        roomNumber: ttRoom,
      }),
    });
    setTtMessage('Timetable slot added.');
    await loadData();
  };

  const handleDeleteSlot = async (id: number) => {
    await apiRequest(`/hod/timetable/${id}`, { method: 'DELETE' });
    await loadData();
  };

  const exportDeptReportPdf = () => {
    if (!data) return;
    downloadPdfTableReport(
      `${data.department.code}_Department_Report.pdf`,
      `${data.department.name} (${data.department.code})`,
      `HOD Performance Report · ${data.department.hod_name}`,
      ['Subject Code', 'Course Name', 'Semester', 'Attendance %', 'Avg Marks', 'Pass Rate %'],
      data.subjectPerformance.map((s) => [
        s.code,
        s.name,
        s.semester,
        `${s.attendance_pct}%`,
        s.avg_marks,
        `${s.pass_pct}%`,
      ])
    );
  };

  return (
    <ErpShell
      user={user}
      navItems={NAV_ITEMS}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      announcements={announcements}
      onLogout={onLogout}
    >
      {loading || !data ? (
        <div className="p-8 text-sm text-slate-500">Loading Department HOD Dashboard...</div>
      ) : (
        <div className="space-y-6">
          {activeTab === 'overview' && (
            <>
              <SectionHeader
                title={`${data.department.name} (${data.department.code})`}
                subtitle={`HOD: ${data.department.hod_name} · ${data.department.building}`}
                actions={
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadExcelWorkbook(
                          `${data.department.code}_Performance.xlsx`,
                          data.department.code,
                          data.subjectPerformance
                        )
                      }
                      className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Export Excel
                    </button>
                    <button
                      type="button"
                      onClick={exportDeptReportPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Department PDF</span>
                    </button>
                  </>
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiMetric label="Department Students" value={data.studentsSummary.total} />
                <KpiMetric label="Department Faculty" value={data.faculty.length} />
                <KpiMetric label="Average CGPA" value={Number(data.studentsSummary.avg_cgpa).toFixed(2)} />
                <KpiMetric
                  label="Students on Probation"
                  value={data.studentsSummary.probation_count}
                  tone={data.studentsSummary.probation_count > 0 ? 'warning' : 'success'}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SimpleBarChart
                  title="Subject Attendance Rates (%)"
                  valueSuffix="%"
                  items={data.subjectPerformance.map((s) => ({
                    label: `${s.code} — ${s.name}`,
                    value: s.attendance_pct,
                    max: 100,
                  }))}
                />
                <SimpleBarChart
                  title="Subject Pass Percentage (%)"
                  valueSuffix="%"
                  items={data.subjectPerformance.map((s) => ({
                    label: `${s.code} — ${s.name}`,
                    value: s.pass_pct,
                    max: 100,
                    secondary: `Avg ${s.avg_marks}`,
                  }))}
                />
              </div>
            </>
          )}

          {activeTab === 'students' && (
            <SharedDirectoryPanel departments={departments} fixedDepartmentId={data.department.id} />
          )}

          {activeTab === 'faculty' && (
            <div className="space-y-4">
              <SectionHeader title="Department Faculty & Course Allocation" />
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Code</th>
                        <th className="px-4 py-3 font-semibold">Faculty Name</th>
                        <th className="px-4 py-3 font-semibold">Designation</th>
                        <th className="px-4 py-3 font-semibold">Specialization</th>
                        <th className="px-4 py-3 font-semibold text-right">Assigned Courses</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.faculty.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono text-slate-700">{f.employee_code}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{f.full_name}</div>
                            <div className="text-[11px] text-slate-500">{f.email}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{f.designation}</td>
                          <td className="px-4 py-3 text-slate-600">{f.specialization}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{f.subject_count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'timetable' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-4">Add Class Schedule Slot</h3>
                {ttMessage ? (
                  <div className="mb-3 p-2.5 rounded bg-emerald-50 text-emerald-800 text-xs">{ttMessage}</div>
                ) : null}
                <form onSubmit={handleAddTimetable} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
                    <select
                      value={ttSubjectId}
                      onChange={(e) => setTtSubjectId(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {data.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.code} — {sub.name} (Sem {sub.semester})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Day</label>
                      <select
                        value={ttDay}
                        onChange={(e) => setTtDay(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'].map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={ttSem}
                        onChange={(e) => setTtSem(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Time Slot</label>
                      <input
                        type="text"
                        required
                        value={ttSlot}
                        onChange={(e) => setTtSlot(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Room</label>
                      <input
                        type="text"
                        required
                        value={ttRoom}
                        onChange={(e) => setTtRoom(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Save Slot</span>
                  </button>
                </form>
              </div>

              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Department Weekly Timetable</h3>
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
                        <th className="px-4 py-3 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.timetable.map((slot) => (
                        <tr key={slot.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-semibold text-slate-900">{slot.day_of_week}</td>
                          <td className="px-4 py-3 font-mono text-slate-700">{slot.time_slot}</td>
                          <td className="px-4 py-3">
                            <span className="font-mono font-semibold text-blue-900">{slot.subject_code}</span> ·{' '}
                            {slot.subject_name}
                          </td>
                          <td className="px-4 py-3 text-slate-700">{slot.faculty_name}</td>
                          <td className="px-4 py-3 font-mono text-slate-600">{slot.room_number}</td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(slot.id)}
                              className="p-1 text-slate-400 hover:text-red-700"
                              aria-label="Remove timetable slot"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </ErpShell>
  );
}
