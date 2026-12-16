import React, { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Search } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { downloadExcelWorkbook, downloadPdfTableReport } from '../../lib/exportReports';
import type { Department } from '../../types/erp';
import { PaginationBar, SectionHeader, StatusText } from '../ui/ErpPrimitives';

export interface StudentRow {
  id: number;
  roll_number: string;
  full_name: string;
  email: string;
  phone: string;
  department_id: number;
  dept_code: string;
  dept_name: string;
  semester: number;
  section: string;
  batch_year: number;
  cgpa: number;
  attendance_pct: number;
  academic_status: string;
}

export function SharedDirectoryPanel({
  departments,
  fixedDepartmentId,
  onSelectStudentForReportCard,
}: {
  departments: Department[];
  fixedDepartmentId?: number | null;
  onSelectStudentForReportCard?: (studentId: number) => void;
}) {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState('');
  const [deptId, setDeptId] = useState<string>(fixedDepartmentId ? String(fixedDepartmentId) : '');
  const [semester, setSemester] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 8, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '8',
      });
      if (search.trim()) qs.set('search', search.trim());
      if (fixedDepartmentId) {
        qs.set('departmentId', String(fixedDepartmentId));
      } else if (deptId) {
        qs.set('departmentId', deptId);
      }
      if (semester) qs.set('semester', semester);
      if (status) qs.set('status', status);

      const data = await apiRequest<{
        students: StudentRow[];
        pagination: { page: number; pageSize: number; total: number; totalPages: number };
      }>(`/directory/students?${qs.toString()}`);
      setStudents(data.students);
      setPagination(data.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load students.');
    } finally {
      setLoading(false);
    }
  }, [page, search, deptId, semester, status, fixedDepartmentId]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const exportExcel = () => {
    downloadExcelWorkbook(
      'Student_Directory.xlsx',
      'Students',
      students.map((s) => ({
        RollNumber: s.roll_number,
        FullName: s.full_name,
        Department: s.dept_code,
        Semester: s.semester,
        Section: s.section,
        AttendancePct: `${s.attendance_pct}%`,
        CGPA: s.cgpa,
        Status: s.academic_status,
        Email: s.email,
      }))
    );
  };

  const exportPdf = () => {
    downloadPdfTableReport(
      'Student_Directory.pdf',
      'Institutional Student Directory',
      'Filtered Academic Registry',
      ['Roll No', 'Student Name', 'Dept', 'Sem', 'Attendance', 'CGPA', 'Status'],
      students.map((s) => [
        s.roll_number,
        s.full_name,
        s.dept_code,
        s.semester,
        `${s.attendance_pct}%`,
        Number(s.cgpa).toFixed(2),
        s.academic_status,
      ])
    );
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Student Records Directory"
        subtitle="Search, filter by department or semester, and export official student registers"
        actions={
          <>
            <button
              type="button"
              onClick={exportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              <span>Export Excel</span>
            </button>
            <button
              type="button"
              onClick={exportPdf}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-900 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export PDF</span>
            </button>
          </>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, roll no, email..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
            />
          </div>

          {!fixedDepartmentId ? (
            <select
              value={deptId}
              onChange={(e) => {
                setDeptId(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-600 font-medium">
              Department Scoped
            </div>
          )}

          <select
            value={semester}
            onChange={(e) => {
              setSemester(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
          >
            <option value="">All Semesters</option>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
              <option key={s} value={s}>
                Semester {s}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-800"
          >
            <option value="">All Academic Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="PROBATION">PROBATION</option>
            <option value="GRADUATED">GRADUATED</option>
          </select>
        </div>

        {error ? (
          <div className="p-4 text-xs text-red-700 bg-red-50">{error}</div>
        ) : loading ? (
          <div className="p-6 text-xs text-slate-500">Loading student records...</div>
        ) : students.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">No students match the selected criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Roll Number</th>
                  <th className="px-4 py-3 font-semibold">Student Name</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Sem / Sec</th>
                  <th className="px-4 py-3 font-semibold text-right">Attendance</th>
                  <th className="px-4 py-3 font-semibold text-right">CGPA</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  {onSelectStudentForReportCard ? (
                    <th className="px-4 py-3 font-semibold text-right">Transcript</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-medium text-slate-900">{s.roll_number}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{s.full_name}</div>
                      <div className="text-[11px] text-slate-500">{s.email}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{s.dept_code}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">
                      Sem {s.semester} · {s.section}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">{s.attendance_pct}%</td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {Number(s.cgpa).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={s.academic_status} />
                    </td>
                    {onSelectStudentForReportCard ? (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectStudentForReportCard(s.id)}
                          className="text-blue-800 hover:underline font-semibold whitespace-nowrap"
                        >
                          Report Card
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
}
