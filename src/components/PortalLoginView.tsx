import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  ClipboardCheck,
  CreditCard,
  GraduationCap,
  Lock,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { loginToPortal } from '../lib/api';
import { ROLE_PORTALS, type AuthUser, type PortalMetadata, type UserRole } from '../types/erp';

const ROLE_ICONS: Record<UserRole, React.ComponentType<{ className?: string }>> = {
  PRINCIPAL: Building2,
  HOD: UserCheck,
  FACULTY: Users,
  STUDENT: GraduationCap,
  LIBRARY: BookOpen,
  ACCOUNTS: CreditCard,
  EXAMINATION: ClipboardCheck,
  ADMIN: ShieldCheck,
};

export function PortalLoginView({
  selectedRole,
  onSelectRole,
  onAuthenticated,
}: {
  selectedRole: UserRole | null;
  onSelectRole: (role: UserRole | null) => void;
  onAuthenticated: (user: AuthUser) => void;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  const activePortal: PortalMetadata | undefined = ROLE_PORTALS.find((p) => p.role === selectedRole);

  const handlePortalChoose = (portal: PortalMetadata) => {
    onSelectRole(portal.role);
    setUsername('');
    setPassword('');
    setError('');
  };

  const handleFillDemo = () => {
    if (!activePortal) return;
    setUsername(activePortal.demoUsername);
    setPassword(activePortal.demoPassword);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePortal) return;
    setError('');
    setLoading(true);
    try {
      const user = await loginToPortal(username.trim(), password, activePortal.role);
      onAuthenticated(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
        <a href="#top" className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Vanguard Academic ERP
        </a>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a href="#portals" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Role Portals
          </a>
          <a href="#architecture" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Security Model
          </a>
          <a href="#credentials" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Demo Access
          </a>
        </nav>
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => handlePortalChoose(ROLE_PORTALS[0])}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            Executive Sign In
          </button>
        </div>
      </header>

      {!activePortal ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-10">
          {/* Hero Split */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center">
              <p className="text-xs font-semibold text-blue-800 tracking-wide">
                Vanguard Institute of Technology · Academic Year 2026–2027
              </p>
              <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
                Unified College Student Management &amp; Role Portals
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                Dedicated, role-isolated authentication gateways for Principal, Department HODs, Faculty, Students,
                Library, Accounts, Examination Department, and System Administration.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span>BCrypt Password Hashing</span>
                <span aria-hidden="true">·</span>
                <span>CSRF &amp; RBAC Protected</span>
                <span aria-hidden="true">·</span>
                <span>PDF &amp; Excel Reporting</span>
              </div>
            </div>
            <div className="lg:col-span-6 relative min-h-[260px] bg-slate-900">
              {!bannerError ? (
                <img
                  src="/src/assets/images/campus_architecture_banner_1797437232907.jpg"
                  alt="Vanguard Institute of Technology Campus Courtyard"
                  referrerPolicy="no-referrer"
                  onError={() => setBannerError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-slate-200 bg-gradient-to-br from-slate-900 to-blue-950">
                  <Building2 className="h-12 w-12 text-blue-300 mb-3" />
                  <span className="text-sm font-medium">Vanguard Institute Campus</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex items-end p-6">
                <p className="text-sm text-white font-medium">
                  8 Independent Institutional Portals · Real-Time Relational Ledger &amp; Audit Trail
                </p>
              </div>
            </div>
          </section>

          {/* 8 Role Portals Grid */}
          <section id="portals" className="space-y-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Select Your Institutional Login Portal</h2>
              <p className="text-sm text-slate-500 mt-1">
                Each gateway strictly validates role credentials and enforces server-side permission boundaries.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {ROLE_PORTALS.map((portal) => {
                const Icon = ROLE_ICONS[portal.role];
                return (
                  <button
                    key={portal.role}
                    type="button"
                    onClick={() => handlePortalChoose(portal)}
                    className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-700 hover:bg-slate-50/70 transition-colors flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <div className="h-10 w-10 rounded-lg bg-slate-100 text-blue-900 flex items-center justify-center group-hover:bg-blue-900 group-hover:text-white transition-colors">
                          <Icon className="h-5 w-5" />
                        </div>
                        <span className="text-xs font-mono text-slate-500">{portal.role}</span>
                      </div>
                      <h3 className="mt-4 text-base font-semibold text-slate-900">{portal.title}</h3>
                      <p className="mt-1 text-xs font-medium text-slate-500">{portal.subtitle}</p>
                      <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">{portal.scopeSummary}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-800">
                      <span>Open {portal.role.toLowerCase()} login</span>
                      <Lock className="h-3.5 w-3.5" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Demo Credentials Table */}
          <section id="credentials" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Portal Evaluation Credentials</h2>
                <p className="text-xs text-slate-500">
                  Every account is stored with a BCrypt hash in the relational database and restricted to its own portal.
                </p>
              </div>
              <span id="architecture" className="text-xs font-mono text-slate-500">
                Spring Boot + MySQL Blueprint Included
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Portal Role</th>
                    <th className="px-4 py-3 font-semibold">Username</th>
                    <th className="px-4 py-3 font-semibold">Demo Password</th>
                    <th className="px-4 py-3 font-semibold">Primary Scope</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ROLE_PORTALS.map((p) => (
                    <tr key={p.role} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{p.title}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-700">{p.demoUsername}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-700">{p.demoPassword}</td>
                      <td className="px-4 py-2.5 text-slate-600">{p.subtitle}</td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handlePortalChoose(p)}
                          className="text-blue-800 hover:underline font-semibold whitespace-nowrap"
                        >
                          Sign In
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      ) : (
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 animate-fade-slide">
            <button
              type="button"
              onClick={() => onSelectRole(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 mb-5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Role Portals</span>
            </button>

            <div className="flex items-center gap-3 mb-4">
              {(() => {
                const Icon = ROLE_ICONS[activePortal.role];
                return (
                  <div className="h-11 w-11 rounded-lg bg-blue-900 text-white flex items-center justify-center shrink-0">
                    <Icon className="h-5 w-5" />
                  </div>
                );
              })()}
              <div>
                <h1 className="text-xl font-bold text-slate-900">{activePortal.title}</h1>
                <p className="text-xs text-slate-500">
                  {activePortal.subtitle} · Role: {activePortal.role}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 mb-5 leading-relaxed">{activePortal.scopeSummary}</p>

            {error ? (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
              >
                {error}
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Username or Institutional Email
                </label>
                <input
                  id="login-username"
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={`e.g. ${activePortal.demoUsername}`}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter portal password"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-blue-900 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 transition-colors disabled:opacity-50"
              >
                {loading ? 'Authenticating...' : `Sign In to ${activePortal.title}`}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between gap-2 text-xs">
              <div className="text-slate-500">
                Demo: <span className="font-mono text-slate-700">{activePortal.demoUsername}</span>
              </div>
              <button
                type="button"
                onClick={handleFillDemo}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-700 font-medium hover:bg-slate-50 whitespace-nowrap"
              >
                Use Demo Credentials
              </button>
            </div>
          </div>
        </main>
      )}

      <footer className="border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <span>Vanguard Institute of Technology · Student Management System</span>
        <span>Role-Based Access Control · Encrypted BCrypt Credentials</span>
      </footer>
    </div>
  );
}
