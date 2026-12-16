import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  FileText,
  GraduationCap,
  Search,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { Announcement, AuthUser, Department, UserRole } from '../../types/erp';
import { ALL_ROLES_LIST } from './adminConstants';
import { ErpShell, type NavItem } from '../ErpShell';
import { KpiMetric, SectionHeader, StatusText } from '../ui/ErpPrimitives';
import { SharedDirectoryPanel } from './SharedDirectoryPanel';

interface AdminOverviewResponse {
  users: Array<{
    id: number;
    username: string;
    email: string;
    full_name: string;
    role: UserRole;
    dept_code: string | null;
    phone: string | null;
    status: string;
    last_login_at: string | null;
  }>;
  departments: Department[];
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    dept_code: string;
    semester: number;
    credits: number;
    faculty_name: string | null;
  }>;
  configs: Array<{
    config_key: string;
    config_value: string;
    description: string;
    updated_at: string;
  }>;
  auditLogs: Array<{
    id: number;
    username: string;
    role: string;
    action: string;
    entity_type: string;
    details: string;
    ip_address: string;
    created_at: string;
  }>;
  roleCounts: Array<{ role: string; count: number }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'users', label: 'Users & Role Security', icon: Users },
  { id: 'students', label: 'Student Enrollment', icon: GraduationCap },
  { id: 'departments', label: 'Departments & Courses', icon: Building2 },
  { id: 'config', label: 'System Configuration', icon: Settings },
  { id: 'audit', label: 'Security Audit Logs', icon: FileText },
];

export function AdminDashboard({
  user,
  announcements,
  onLogout,
}: {
  user: AuthUser;
  announcements: Announcement[];
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState('users');
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [banner, setBanner] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Create user state
  const [uUsername, setUUsername] = useState('');
  const [uEmail, setUEmail] = useState('');
  const [uFullName, setUFullName] = useState('');
  const [uRole, setURole] = useState<UserRole>('FACULTY');
  const [uPassword, setUPassword] = useState('');
  const [uDeptId, setUDeptId] = useState('');

  // Enroll student state
  const [sRoll, setSRoll] = useState('');
  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sDeptId, setSDeptId] = useState('1');
  const [sSem, setSSem] = useState('1');

  // Create department state
  const [dCode, setDCode] = useState('');
  const [dName, setDName] = useState('');
  const [dHod, setDHod] = useState('');
  const [dBldg, setDBldg] = useState('');

  // Config drafts
  const [cfgDrafts, setCfgDrafts] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    if (roleFilter) qs.set('role', roleFilter);
    const res = await apiRequest<AdminOverviewResponse>(`/admin/overview?${qs.toString()}`);
    setData(res);
    const nextCfg: Record<string, string> = {};
    res.configs.forEach((c) => {
      nextCfg[c.config_key] = c.config_value;
    });
    setCfgDrafts(nextCfg);
  }, [search, roleFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBanner('');
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: uUsername,
          email: uEmail,
          fullName: uFullName,
          role: uRole,
          password: uPassword,
          departmentId: uDeptId ? Number(uDeptId) : null,
        }),
      });
      setUUsername('');
      setUEmail('');
      setUFullName('');
      setUPassword('');
      setBanner(`Created ${uRole} user account with BCrypt hashing.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create user.');
    }
  };

  const handleToggleStatus = async (id: number, currentStatus: string) => {
    setErrorMsg('');
    const nextStatus = currentStatus === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiRequest(`/admin/users/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      setBanner(`Updated user #${id} status to ${nextStatus}.`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiRequest('/admin/students', {
        method: 'POST',
        body: JSON.stringify({
          rollNumber: sRoll,
          fullName: sName,
          email: sEmail,
          phone: sPhone,
          departmentId: Number(sDeptId),
          semester: Number(sSem),
        }),
      });
      setSRoll('');
      setSName('');
      setSEmail('');
      setSPhone('');
      setBanner('Student enrolled into database.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to enroll student.');
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await apiRequest('/admin/departments', {
        method: 'POST',
        body: JSON.stringify({ code: dCode, name: dName, hodName: dHod, building: dBldg }),
      });
      setDCode('');
      setDName('');
      setDHod('');
      setDBldg('');
      setBanner('Department added.');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create department.');
    }
  };

  const handleSaveConfig = async (key: string) => {
    await apiRequest('/admin/configs', {
      method: 'PUT',
      body: JSON.stringify({ configKey: key, configValue: cfgDrafts[key] }),
    });
    setBanner(`Updated configuration ${key}.`);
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
        <div className="p-8 text-sm text-slate-500">Loading System Administration Console...</div>
      </ErpShell>
    );
  }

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
        {errorMsg ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiMetric label="Total User Accounts" value={data.users.length} subtext="Across 8 institutional roles" />
          <KpiMetric label="Academic Departments" value={data.departments.length} />
          <KpiMetric label="Registered Courses" value={data.subjects.length} />
          <KpiMetric label="Audit Trail Entries" value={data.auditLogs.length} subtext="Security & mutation tracking" />
        </div>

        {activeTab === 'users' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 h-fit">
              <div className="flex items-center gap-2 mb-4">
                <UserPlus className="h-4 w-4 text-blue-900" />
                <h3 className="text-sm font-semibold text-slate-900">Provision New Portal Account</h3>
              </div>
              <form onSubmit={handleCreateUser} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Username"
                  value={uUsername}
                  onChange={(e) => setUUsername(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Institutional Email"
                  value={uEmail}
                  onChange={(e) => setUEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={uFullName}
                  onChange={(e) => setUFullName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={uRole}
                    onChange={(e) => setURole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {ALL_ROLES_LIST.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <select
                    value={uDeptId}
                    onChange={(e) => setUDeptId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">No Dept</option>
                    {data.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Initial Password (min 8 chars)"
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                >
                  Create BCrypt User
                </button>
              </form>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search users..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All Roles</option>
                  {ALL_ROLES_LIST.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">User</th>
                      <th className="px-4 py-3 font-semibold">Role</th>
                      <th className="px-4 py-3 font-semibold">Dept</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      <th className="px-4 py-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{u.full_name}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {u.username} · {u.email}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-blue-900">{u.role}</td>
                        <td className="px-4 py-3 text-slate-600">{u.dept_code || '—'}</td>
                        <td className="px-4 py-3">
                          <StatusText status={u.status} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u.id, u.status)}
                            className="text-xs font-semibold text-slate-700 hover:text-blue-900 underline"
                          >
                            {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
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

        {activeTab === 'students' && (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Quick Student Enrollment</h3>
              <form onSubmit={handleEnrollStudent} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Roll Number"
                  value={sRoll}
                  onChange={(e) => setSRoll(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Full Name"
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Email"
                  value={sEmail}
                  onChange={(e) => setSEmail(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Phone"
                  value={sPhone}
                  onChange={(e) => setSPhone(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <select
                  value={sDeptId}
                  onChange={(e) => setSDeptId(e.target.value)}
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={sSem}
                    onChange={(e) => setSSem(e.target.value)}
                    className="w-16 px-2 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="flex-1 px-3 py-2 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                  >
                    Enroll
                  </button>
                </div>
              </form>
            </div>
            <SharedDirectoryPanel departments={data.departments} />
          </div>
        )}

        {activeTab === 'departments' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 h-fit">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Add Academic Department</h3>
              <form onSubmit={handleCreateDept} className="space-y-3">
                <input
                  type="text"
                  required
                  placeholder="Code (e.g. CIVIL)"
                  value={dCode}
                  onChange={(e) => setDCode(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Department Name"
                  value={dName}
                  onChange={(e) => setDName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="HOD Name"
                  value={dHod}
                  onChange={(e) => setDHod(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Building Name"
                  value={dBldg}
                  onChange={(e) => setDBldg(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 bg-blue-900 text-white text-xs font-semibold rounded-lg hover:bg-blue-800"
                >
                  Create Department
                </button>
              </form>
            </div>

            <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Departments &amp; Subjects</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Department</th>
                      <th className="px-4 py-3 font-semibold">HOD</th>
                      <th className="px-4 py-3 font-semibold">Building</th>
                      <th className="px-4 py-3 font-semibold text-right">Students</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.departments.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-semibold text-blue-900">{d.code}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{d.name}</td>
                        <td className="px-4 py-3 text-slate-700">{d.hod_name}</td>
                        <td className="px-4 py-3 text-slate-600">{d.building}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{d.student_count ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'config' && (
          <div className="space-y-4">
            <SectionHeader
              title="Institutional System Parameters"
              subtitle="Live academic policies, attendance thresholds, and library fine configurations"
            />
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {data.configs.map((cfg) => (
                <div
                  key={cfg.config_key}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-mono text-xs font-semibold text-blue-900">{cfg.config_key}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{cfg.description}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="text"
                      value={cfgDrafts[cfg.config_key] ?? cfg.config_value}
                      onChange={(e) =>
                        setCfgDrafts((prev) => ({ ...prev, [cfg.config_key]: e.target.value }))
                      }
                      className="w-56 px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveConfig(cfg.config_key)}
                      className="px-3 py-1.5 rounded-lg bg-blue-900 text-white text-xs font-semibold hover:bg-blue-800"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'audit' && (
          <div className="space-y-4">
            <SectionHeader
              title="Security & Database Audit Logs"
              subtitle="Immutable record of authentication events, unauthorized attempts, and data mutations"
            />
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Timestamp</th>
                      <th className="px-4 py-3 font-semibold">User &amp; Role</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                      <th className="px-4 py-3 font-semibold">Details</th>
                      <th className="px-4 py-3 font-semibold">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.auditLogs.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">{l.created_at}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          <span className="inline-flex items-center gap-1">
                            <ShieldCheck className="h-3.5 w-3.5 text-blue-800" />
                            {l.username} · {l.role}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-blue-900">{l.action}</td>
                        <td className="px-4 py-2.5 text-slate-700">{l.details}</td>
                        <td className="px-4 py-2.5 font-mono text-slate-500">{l.ip_address}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </ErpShell>
  );
}
