import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Calendar, CheckSquare, ClipboardList, FileEdit, MessageSquare } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { Announcement, AuthUser } from '../../types/erp';
import { ErpShell, type NavItem } from '../ErpShell';
import { KpiMetric, SectionHeader, StatusText } from '../ui/ErpPrimitives';

interface FacultyOverviewResponse {
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    semester: number;
    credits: number;
    dept_code: string;
    enrolled_count: number;
  }>;
  timetable: Array<{
    id: number;
    day_of_week: string;
    time_slot: string;
    subject_code: string;
    subject_name: string;
    room_number: string;
    semester: number;
  }>;
  assignments: Array<{
    id: number;
    subject_id: number;
    subject_code: string;
    subject_name: string;
    title: string;
    description: string;
    due_date: string;
    max_marks: number;
    submission_count: number;
  }>;
  submissions: Array<{
    id: number;
    assignment_title: string;
    subject_code: string;
    max_marks: number;
    roll_number: string;
    student_name: string;
    submission_text: string;
    submitted_at: string;
    marks_awarded: number | null;
    feedback: string | null;
    status: string;
  }>;
  messages: Array<{
    id: number;
    subject_line: string;
    body: string;
    semester: number;
    created_at: string;
  }>;
}

interface RosterStudent {
  student_id: number;
  roll_number: string;
  full_name: string;
  semester: number;
  section: string;
  day_status: string | null;
  internal_marks: number | null;
  external_marks: number | null;
  total_marks: number | null;
  grade: string | null;
  subject_attendance_pct: number;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'classes', label: 'Assigned Classes', icon: BookOpen },
  { id: 'attendance', label: 'Mark Attendance', icon: CheckSquare },
  { id: 'marks', label: 'Internal Marks', icon: FileEdit },
  { id: 'assignments', label: 'Assignments', icon: ClipboardList },
  { id: 'timetable', label: 'Timetable & Messages', icon: Calendar },
];

export function FacultyDashboard({
  user,
  announcements,
  onLogout,
}: {
  user: AuthUser;
  announcements: Announcement[];
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState('classes');
  const [data, setData] = useState<FacultyOverviewResponse | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [attDraft, setAttDraft] = useState<Record<number, string>>({});
  const [marksDraft, setMarksDraft] = useState<Record<number, string>>({});
  const [bannerMsg, setBannerMsg] = useState('');

  // Assignment form
  const [assignTitle, setAssignTitle] = useState('');
  const [assignDesc, setAssignDesc] = useState('');
  const [assignDue, setAssignDue] = useState('2026-12-28');
  const [assignMax, setAssignMax] = useState('20');

  // Message form
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');

  // Grading inline
  const [gradeInputs, setGradeInputs] = useState<Record<number, { marks: string; feedback: string }>>({});

  const loadOverview = useCallback(async () => {
    const res = await apiRequest<FacultyOverviewResponse>('/faculty/overview');
    setData(res);
    if (res.subjects.length > 0 && !selectedSubjectId) {
      setSelectedSubjectId(res.subjects[0].id);
    }
  }, [selectedSubjectId]);

  const loadRoster = useCallback(async () => {
    if (!selectedSubjectId) return;
    const res = await apiRequest<{ roster: RosterStudent[] }>(
      `/faculty/subject/${selectedSubjectId}/roster?date=${encodeURIComponent(attDate)}`
    );
    setRoster(res.roster);
    const nextAtt: Record<number, string> = {};
    const nextMarks: Record<number, string> = {};
    res.roster.forEach((r) => {
      nextAtt[r.student_id] = r.day_status || 'PRESENT';
      nextMarks[r.student_id] = r.internal_marks !== null && r.internal_marks !== undefined ? String(r.internal_marks) : '0';
    });
    setAttDraft(nextAtt);
    setMarksDraft(nextMarks);
  }, [selectedSubjectId, attDate]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    void loadRoster();
  }, [loadRoster]);

  const handleSaveAttendance = async () => {
    if (!selectedSubjectId) return;
    setBannerMsg('');
    const records = roster.map((r) => ({
      studentId: r.student_id,
      status: attDraft[r.student_id] || 'PRESENT',
    }));
    await apiRequest('/faculty/attendance', {
      method: 'POST',
      body: JSON.stringify({ subjectId: selectedSubjectId, date: attDate, records }),
    });
    setBannerMsg(`Attendance saved for ${records.length} students on ${attDate}.`);
    await loadRoster();
  };

  const handleSaveInternalMarks = async () => {
    if (!selectedSubjectId) return;
    setBannerMsg('');
    const entries = roster.map((r) => ({
      studentId: r.student_id,
      internalMarks: Number(marksDraft[r.student_id] ?? 0),
    }));
    await apiRequest('/faculty/internal-marks', {
      method: 'POST',
      body: JSON.stringify({ subjectId: selectedSubjectId, entries }),
    });
    setBannerMsg(`Internal marks updated for ${entries.length} students.`);
    await loadRoster();
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId) return;
    await apiRequest('/faculty/assignments', {
      method: 'POST',
      body: JSON.stringify({
        subjectId: selectedSubjectId,
        title: assignTitle,
        description: assignDesc,
        dueDate: assignDue,
        maxMarks: Number(assignMax),
      }),
    });
    setAssignTitle('');
    setAssignDesc('');
    setBannerMsg('Assignment published to students.');
    await loadOverview();
  };

  const handleGradeSubmission = async (submissionId: number) => {
    const draft = gradeInputs[submissionId];
    if (!draft || draft.marks === '') return;
    await apiRequest(`/faculty/submissions/${submissionId}/grade`, {
      method: 'POST',
      body: JSON.stringify({ marksAwarded: Number(draft.marks), feedback: draft.feedback || 'Evaluated' }),
    });
    setBannerMsg('Submission graded.');
    await loadOverview();
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/faculty/messages', {
      method: 'POST',
      body: JSON.stringify({ semester: 5, subjectLine: msgSubject, body: msgBody }),
    });
    setMsgSubject('');
    setMsgBody('');
    setBannerMsg('Message broadcasted to class students.');
    await loadOverview();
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
      {!data ? (
        <div className="p-8 text-sm text-slate-500">Loading Faculty workspace...</div>
      ) : (
        <div className="space-y-6">
          {bannerMsg ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 flex items-center justify-between">
              <span>{bannerMsg}</span>
              <button type="button" onClick={() => setBannerMsg('')} className="underline">
                Dismiss
              </button>
            </div>
          ) : null}

          {activeTab === 'classes' && (
            <>
              <SectionHeader
                title="Assigned Courses & Class Roster"
                subtitle="Select a course below to manage attendance, internal assessments, and assignments"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <KpiMetric label="Assigned Courses" value={data.subjects.length} />
                <KpiMetric label="Active Assignments" value={data.assignments.length} />
                <KpiMetric label="Student Submissions" value={data.submissions.length} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {data.subjects.map((sub) => (
                  <div key={sub.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono font-semibold text-blue-900">{sub.code}</span>
                        <span>
                          {sub.dept_code} · Sem {sub.semester} · {sub.credits} Credits
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-semibold text-slate-900">{sub.name}</h3>
                      <p className="mt-1 text-xs text-slate-600 tabular-nums">{sub.enrolled_count} enrolled students</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubjectId(sub.id);
                          setActiveTab('attendance');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800"
                      >
                        Mark Attendance
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubjectId(sub.id);
                          setActiveTab('marks');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                      >
                        Internal Marks
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeTab === 'attendance' && (
            <div className="space-y-4">
              <SectionHeader
                title="Daily Attendance Register"
                subtitle="Mark Present, Absent, or Late for each student in your assigned course"
                actions={
                  <button
                    type="button"
                    onClick={handleSaveAttendance}
                    className="px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    Save Attendance Register
                  </button>
                }
              />

              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
                  <select
                    value={selectedSubjectId ?? ''}
                    onChange={(e) => setSelectedSubjectId(Number(e.target.value))}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {data.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Session Date</label>
                  <input
                    type="date"
                    value={attDate}
                    onChange={(e) => setAttDate(e.target.value)}
                    className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Roll Number</th>
                        <th className="px-4 py-3 font-semibold">Student Name</th>
                        <th className="px-4 py-3 font-semibold text-right">Overall %</th>
                        <th className="px-4 py-3 font-semibold">Session Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {roster.map((r) => (
                        <tr key={r.student_id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-medium text-slate-900">{r.roll_number}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">{r.full_name}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{r.subject_attendance_pct}%</td>
                          <td className="px-4 py-3">
                            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 gap-1">
                              {['PRESENT', 'ABSENT', 'LATE'].map((st) => {
                                const active = (attDraft[r.student_id] || 'PRESENT') === st;
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => setAttDraft((prev) => ({ ...prev, [r.student_id]: st }))}
                                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                      active
                                        ? st === 'PRESENT'
                                          ? 'bg-emerald-700 text-white'
                                          : st === 'ABSENT'
                                          ? 'bg-red-700 text-white'
                                          : 'bg-amber-600 text-white'
                                        : 'text-slate-600 hover:bg-white'
                                    }`}
                                  >
                                    {st}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'marks' && (
            <div className="space-y-4">
              <SectionHeader
                title="Internal Assessment Marks (Max 40)"
                subtitle="Enter mid-term & assignment internal scores; total grades update automatically"
                actions={
                  <button
                    type="button"
                    onClick={handleSaveInternalMarks}
                    className="px-4 py-2 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    Save Internal Marks
                  </button>
                }
              />
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
                <select
                  value={selectedSubjectId ?? ''}
                  onChange={(e) => setSelectedSubjectId(Number(e.target.value))}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {data.subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Roll Number</th>
                        <th className="px-4 py-3 font-semibold">Student Name</th>
                        <th className="px-4 py-3 font-semibold">Internal (0–40)</th>
                        <th className="px-4 py-3 font-semibold text-right">External (60)</th>
                        <th className="px-4 py-3 font-semibold text-right">Current Total</th>
                        <th className="px-4 py-3 font-semibold">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {roster.map((r) => (
                        <tr key={r.student_id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-mono font-medium text-slate-900">{r.roll_number}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">{r.full_name}</td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              min={0}
                              max={40}
                              value={marksDraft[r.student_id] ?? '0'}
                              onChange={(e) =>
                                setMarksDraft((prev) => ({ ...prev, [r.student_id]: e.target.value }))
                              }
                              className="w-24 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                            />
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">{r.external_marks ?? 0}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                            {r.total_marks ?? 0}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-blue-900">{r.grade ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'assignments' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
                <h3 className="text-sm font-semibold text-slate-900 mb-4">Publish New Assignment</h3>
                <form onSubmit={handleCreateAssignment} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Course</label>
                    <select
                      value={selectedSubjectId ?? ''}
                      onChange={(e) => setSelectedSubjectId(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      {data.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Assignment Title</label>
                    <input
                      type="text"
                      required
                      value={assignTitle}
                      onChange={(e) => setAssignTitle(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
                      <input
                        type="date"
                        required
                        value={assignDue}
                        onChange={(e) => setAssignDue(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Max Marks</label>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        value={assignMax}
                        onChange={(e) => setAssignMax(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Instructions</label>
                    <textarea
                      required
                      rows={3}
                      value={assignDesc}
                      onChange={(e) => setAssignDesc(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                  >
                    Create Assignment
                  </button>
                </form>
              </div>

              <div className="lg:col-span-8 space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">Published Assignments</h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {data.assignments.map((a) => (
                      <div key={a.id} className="p-4 flex items-start justify-between gap-4">
                        <div>
                          <div className="text-xs font-mono text-blue-900 font-semibold">
                            {a.subject_code} · Due {a.due_date} · Max {a.max_marks} marks
                          </div>
                          <div className="text-sm font-semibold text-slate-900 mt-0.5">{a.title}</div>
                          <p className="text-xs text-slate-600 mt-1">{a.description}</p>
                        </div>
                        <span className="text-xs font-mono text-slate-700 shrink-0">
                          {a.submission_count} submissions
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h3 className="text-sm font-semibold text-slate-900">Evaluate Student Submissions</h3>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {data.submissions.map((s) => (
                      <div key={s.id} className="p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-semibold text-slate-900">
                            {s.student_name} ({s.roll_number}) · {s.subject_code} — {s.assignment_title}
                          </div>
                          <StatusText status={s.status} />
                        </div>
                        <p className="text-xs text-slate-600">{s.submission_text}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="number"
                            min={0}
                            max={s.max_marks}
                            placeholder={`Marks / ${s.max_marks}`}
                            value={
                              gradeInputs[s.id]?.marks ?? (s.marks_awarded !== null ? String(s.marks_awarded) : '')
                            }
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [s.id]: { marks: e.target.value, feedback: prev[s.id]?.feedback || s.feedback || '' },
                              }))
                            }
                            className="w-28 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                          />
                          <input
                            type="text"
                            placeholder="Evaluation remarks"
                            value={gradeInputs[s.id]?.feedback ?? (s.feedback || '')}
                            onChange={(e) =>
                              setGradeInputs((prev) => ({
                                ...prev,
                                [s.id]: {
                                  marks:
                                    prev[s.id]?.marks ?? (s.marks_awarded !== null ? String(s.marks_awarded) : ''),
                                  feedback: e.target.value,
                                },
                              }))
                            }
                            className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                          />
                          <button
                            type="button"
                            onClick={() => handleGradeSubmission(s.id)}
                            className="px-3 py-1.5 rounded-md bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800"
                          >
                            Save Grade
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'timetable' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">My Teaching Schedule</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Day</th>
                        <th className="px-4 py-3 font-semibold">Time</th>
                        <th className="px-4 py-3 font-semibold">Course</th>
                        <th className="px-4 py-3 font-semibold">Room</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.timetable.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3 font-semibold text-slate-900">{t.day_of_week}</td>
                          <td className="px-4 py-3 font-mono text-slate-700">{t.time_slot}</td>
                          <td className="px-4 py-3">
                            <span className="font-mono font-semibold text-blue-900">{t.subject_code}</span> ·{' '}
                            {t.subject_name}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600">{t.room_number}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-blue-900" />
                  <h3 className="text-sm font-semibold text-slate-900">Student Class Communication</h3>
                </div>
                <form onSubmit={handleSendMessage} className="space-y-3">
                  <input
                    type="text"
                    required
                    placeholder="Subject line"
                    value={msgSubject}
                    onChange={(e) => setMsgSubject(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <textarea
                    required
                    rows={3}
                    placeholder="Write message to Semester 5 students..."
                    value={msgBody}
                    onChange={(e) => setMsgBody(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                  >
                    Send Class Message
                  </button>
                </form>
                <div className="pt-3 border-t border-slate-200 space-y-2.5">
                  {data.messages.map((m) => (
                    <div key={m.id} className="text-xs border-b border-slate-100 pb-2">
                      <div className="font-semibold text-slate-900">{m.subject_line}</div>
                      <div className="text-slate-600 mt-0.5">{m.body}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{m.created_at.slice(0, 10)}</div>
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
