import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Megaphone,
  Trash2,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { downloadExcelWorkbook, downloadPdfTableReport } from '../../lib/exportReports';
import type { Announcement, AuthUser, Department } from '../../types/erp';
import { ErpShell, type NavItem } from '../ErpShell';
import { KpiMetric, SectionHeader, SimpleBarChart, StatusText } from '../ui/ErpPrimitives';
import { SharedDirectoryPanel } from './SharedDirectoryPanel';

interface PrincipalOverviewResponse {
  kpis: {
    totalStudents: number;
    activeStudents: number;
    totalFaculty: number;
    totalDepartments: number;
    avgAttendance: number;
    examPassRate: number;
    totalFeeCollected: number;
    totalFeePending: number;
    overdueBooks: number;
  };
  departmentStats: Array<{
    id: number;
    code: string;
    name: string;
    hod_name: string;
    building: string;
    intake_capacity: number;
    student_count: number;
    faculty_count: number;
    avg_cgpa: number;
    attendance_pct: number;
  }>;
  facultyList: Array<{
    id: number;
    employee_code: string;
    full_name: string;
    email: string;
    phone: string;
    designation: string;
    qualification: string;
    specialization: string;
    dept_code: string;
    subject_count: number;
  }>;
  examSummary: Array<{
    code: string;
    name: string;
    dept_code: string;
    appeared: number;
    passed: number;
    avg_marks: number;
  }>;
  recentAudit: Array<{
    id: number;
    username: string;
    role: string;
    action: string;
    details: string;
    created_at: string;
  }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'College Overview', icon: BarChart3 },
  { id: 'departments', label: 'Departments & Faculty', icon: Building2 },
  { id: 'students', label: 'Student Statistics', icon: GraduationCap },
  { id: 'academics', label: 'Exams & Finance', icon: Users },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
];

export function PrincipalDashboard({
  user,
  announcements,
  onRefreshAnnouncements,
  onLogout,
}: {
  user: AuthUser;
  announcements: Announcement[];
  onRefreshAnnouncements: () => Promise<void>;
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [data, setData] = useState<PrincipalOverviewResponse | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetRole, setTargetRole] = useState('ALL');
  const [priority, setPriority] = useState('IMPORTANT');
  const [feedback, setFeedback] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [overview, deptRes] = await Promise.all([
        apiRequest<PrincipalOverviewResponse>('/principal/overview'),
        apiRequest<{ departments: Department[] }>('/directory/departments'),
      ]);
      setData(overview);
      setDepartments(deptRes.departments);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    await apiRequest('/announcements', {
      method: 'POST',
      body: JSON.stringify({ title, message, targetRole, priority }),
    });
    setTitle('');
    setMessage('');
    setFeedback('Announcement published institution-wide.');
    await onRefreshAnnouncements();
  };

  const handleDeleteAnnouncement = async (id: number) => {
    await apiRequest(`/announcements/${id}`, { method: 'DELETE' });
    await onRefreshAnnouncements();
  };

  const handleExportInstitutionPdf = () => {
    if (!data) return;
    downloadPdfTableReport(
      'Principal_Institution_Report.pdf',
      'Executive Institutional Performance Report',
      'Department-Level Academic & Attendance Summary',
      ['Dept Code', 'Department Name', 'HOD', 'Students', 'Faculty', 'Avg CGPA', 'Attendance %'],
      data.departmentStats.map((d) => [
        d.code,
        d.name,
        d.hod_name,
        d.student_count,
        d.faculty_count,
        Number(d.avg_cgpa).toFixed(2),
        `${d.attendance_pct}%`,
      ])
    );
  };

  const handleExportInstitutionExcel = () => {
    if (!data) return;
    downloadExcelWorkbook(
      'Principal_Institution_Report.xlsx',
      'Departments',
      data.departmentStats.map((d) => ({
        Code: d.code,
        Department: d.name,
        HOD: d.hod_name,
        Building: d.building,
        Students: d.student_count,
        Faculty: d.faculty_count,
        AvgCGPA: d.avg_cgpa,
        AttendancePct: d.attendance_pct,
      }))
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
        <div className="p-8 text-sm text-slate-500">Loading Principal institutional analytics...</div>
      ) : (
        <div className="space-y-6">
          {activeTab === 'overview' && (
            <>
              <SectionHeader
                title="Principal Executive Overview"
                subtitle="Institution-wide student enrollment, faculty strength, examination pass rates, and fee realization"
                actions={
                  <>
                    <button
                      type="button"
                      onClick={handleExportInstitutionExcel}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Download Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportInstitutionPdf}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Executive PDF</span>
                    </button>
                  </>
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiMetric
                  label="Total Enrolled Students"
                  value={data.kpis.totalStudents}
                  subtext={`${data.kpis.activeStudents} active standing across ${data.kpis.totalDepartments} depts`}
                />
                <KpiMetric
                  label="Overall Attendance Rate"
                  value={`${data.kpis.avgAttendance}%`}
                  subtext="75% institutional eligibility baseline"
                  tone={data.kpis.avgAttendance >= 75 ? 'success' : 'warning'}
                />
                <KpiMetric
                  label="Published Exam Pass Rate"
                  value={`${data.kpis.examPassRate}%`}
                  subtext="Evaluated end-semester courses"
                  tone={data.kpis.examPassRate >= 80 ? 'success' : 'warning'}
                />
                <KpiMetric
                  label="Tuition Fee Collected"
                  value={`₹${data.kpis.totalFeeCollected.toLocaleString('en-IN')}`}
                  subtext={`₹${data.kpis.totalFeePending.toLocaleString('en-IN')} pending dues`}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <SimpleBarChart
                  title="Department Attendance Rate (%)"
                  valueSuffix="%"
                  items={data.departmentStats.map((d) => ({
                    label: `${d.code} — ${d.name}`,
                    value: d.attendance_pct,
                    max: 100,
                    secondary: `${d.student_count} students`,
                  }))}
                />
                <SimpleBarChart
                  title="Course Average Marks (Out of 100)"
                  valueSuffix="/100"
                  items={data.examSummary.map((e) => ({
                    label: `${e.code} — ${e.name}`,
                    value: e.avg_marks,
                    max: 100,
                    secondary: `${e.passed}/${e.appeared} passed`,
                  }))}
                />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">Recent Governance &amp; Audit Activity</h3>
                  <span className="text-xs text-slate-500">Live institutional ledger</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                        <th className="px-4 py-2.5 font-semibold">Actor</th>
                        <th className="px-4 py-2.5 font-semibold">Action</th>
                        <th className="px-4 py-2.5 font-semibold">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.recentAudit.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">{log.created_at}</td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {log.username} · {log.role}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-blue-900">{log.action}</td>
                          <td className="px-4 py-2.5 text-slate-600">{log.details}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {activeTab === 'departments' && (
            <div className="space-y-6">
              <SectionHeader
                title="Academic Departments & Faculty Roster"
                subtitle="Institutional department heads, intake capacity, and teaching faculty directory"
              />
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Code</th>
                        <th className="px-4 py-3 font-semibold">Department</th>
                        <th className="px-4 py-3 font-semibold">HOD</th>
                        <th className="px-4 py-3 font-semibold">Building</th>
                        <th className="px-4 py-3 font-semibold text-right">Students</th>
                        <th className="px-4 py-3 font-semibold text-right">Faculty</th>
                        <th className="px-4 py-3 font-semibold text-right">Avg CGPA</th>
                        <th className="px-4 py-3 font-semibold text-right">Attendance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.departmentStats.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-semibold text-blue-900">{d.code}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                          <td className="px-4 py-3 text-slate-700">{d.hod_name}</td>
                          <td className="px-4 py-3 text-slate-600">{d.building}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{d.student_count}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{d.faculty_count}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                            {Number(d.avg_cgpa).toFixed(2)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{d.attendance_pct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Faculty Directory</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Emp Code</th>
                        <th className="px-4 py-3 font-semibold">Name</th>
                        <th className="px-4 py-3 font-semibold">Dept</th>
                        <th className="px-4 py-3 font-semibold">Designation</th>
                        <th className="px-4 py-3 font-semibold">Qualification</th>
                        <th className="px-4 py-3 font-semibold">Specialization</th>
                        <th className="px-4 py-3 font-semibold text-right">Subjects</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.facultyList.map((f) => (
                        <tr key={f.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono text-slate-700">{f.employee_code}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{f.full_name}</div>
                            <div className="text-[11px] text-slate-500">{f.email}</div>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-700">{f.dept_code}</td>
                          <td className="px-4 py-3 text-slate-700">{f.designation}</td>
                          <td className="px-4 py-3 text-slate-600">{f.qualification}</td>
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

          {activeTab === 'students' && <SharedDirectoryPanel departments={departments} />}

          {activeTab === 'academics' && (
            <div className="space-y-6">
              <SectionHeader
                title="Examination Results & Fee Collection Summary"
                subtitle="Cross-departmental academic performance and financial position"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <KpiMetric
                  label="Total Fees Collected"
                  value={`₹${data.kpis.totalFeeCollected.toLocaleString('en-IN')}`}
                  tone="success"
                />
                <KpiMetric
                  label="Pending Fee Receivables"
                  value={`₹${data.kpis.totalFeePending.toLocaleString('en-IN')}`}
                  tone="warning"
                />
                <KpiMetric label="Overdue Library Loans" value={data.kpis.overdueBooks} tone="danger" />
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Subject-Wise Examination Summary</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Subject Code</th>
                        <th className="px-4 py-3 font-semibold">Course Name</th>
                        <th className="px-4 py-3 font-semibold">Department</th>
                        <th className="px-4 py-3 font-semibold text-right">Appeared</th>
                        <th className="px-4 py-3 font-semibold text-right">Passed</th>
                        <th className="px-4 py-3 font-semibold text-right">Avg Marks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.examSummary.map((e) => (
                        <tr key={e.code} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-semibold text-blue-900">{e.code}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">{e.name}</td>
                          <td className="px-4 py-3 text-slate-700">{e.dept_code}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{e.appeared}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                            {e.passed}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{e.avg_marks} / 100</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'announcements' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-base font-semibold text-slate-900 mb-4">Publish Institutional Notice</h3>
                {feedback ? (
                  <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                    {feedback}
                  </div>
                ) : null}
                <form onSubmit={handlePublishAnnouncement} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Convocation & Grade Verification Schedule"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Target Audience</label>
                      <select
                        value={targetRole}
                        onChange={(e) => setTargetRole(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="ALL">All Portals</option>
                        <option value="HOD">HODs</option>
                        <option value="FACULTY">Faculty</option>
                        <option value="STUDENT">Students</option>
                        <option value="EXAMINATION">Examination</option>
                        <option value="ACCOUNTS">Accounts</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="NORMAL">NORMAL</option>
                        <option value="IMPORTANT">IMPORTANT</option>
                        <option value="URGENT">URGENT</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
                    <textarea
                      required
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Write official circular details..."
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                  >
                    Publish Notice
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Active Institutional Circulars</h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {announcements.map((a) => (
                    <div key={a.id} className="p-4 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{a.title}</span>
                          <StatusText status={a.priority} />
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">{a.message}</p>
                        <div className="text-[11px] text-slate-500">
                          Target: {a.target_role} · By {a.author_name} · {a.created_at.slice(0, 10)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAnnouncement(a.id)}
                        aria-label="Delete announcement"
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </ErpShell>
  );
}
