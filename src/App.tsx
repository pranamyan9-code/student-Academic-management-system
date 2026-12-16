/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { PortalLoginView } from './components/PortalLoginView';
import { AccountsDashboard } from './components/dashboards/AccountsDashboard';
import { AdminDashboard } from './components/dashboards/AdminDashboard';
import { ExaminationDashboard } from './components/dashboards/ExaminationDashboard';
import { FacultyDashboard } from './components/dashboards/FacultyDashboard';
import { HodDashboard } from './components/dashboards/HodDashboard';
import { LibraryDashboard } from './components/dashboards/LibraryDashboard';
import { PrincipalDashboard } from './components/dashboards/PrincipalDashboard';
import { StudentDashboard } from './components/dashboards/StudentDashboard';
import { apiRequest, logoutFromPortal } from './lib/api';
import type { Announcement, AuthUser, UserRole } from './types/erp';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [selectedPortalRole, setSelectedPortalRole] = useState<UserRole | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  const refreshAnnouncements = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<{ announcements: Announcement[] }>('/announcements');
      setAnnouncements(res.announcements);
    } catch {
      setAnnouncements([]);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void refreshAnnouncements();
    } else {
      setAnnouncements([]);
    }
  }, [user, refreshAnnouncements]);

  const handleLogout = async () => {
    await logoutFromPortal();
    setUser(null);
    setSelectedPortalRole(null);
  };

  if (!user) {
    return (
      <PortalLoginView
        selectedRole={selectedPortalRole}
        onSelectRole={setSelectedPortalRole}
        onAuthenticated={setUser}
      />
    );
  }

  switch (user.role) {
    case 'PRINCIPAL':
      return (
        <PrincipalDashboard
          user={user}
          announcements={announcements}
          onRefreshAnnouncements={refreshAnnouncements}
          onLogout={handleLogout}
        />
      );
    case 'HOD':
      return <HodDashboard user={user} announcements={announcements} onLogout={handleLogout} />;
    case 'FACULTY':
      return <FacultyDashboard user={user} announcements={announcements} onLogout={handleLogout} />;
    case 'STUDENT':
      return <StudentDashboard user={user} announcements={announcements} onLogout={handleLogout} />;
    case 'LIBRARY':
      return <LibraryDashboard user={user} announcements={announcements} onLogout={handleLogout} />;
    case 'ACCOUNTS':
      return <AccountsDashboard user={user} announcements={announcements} onLogout={handleLogout} />;
    case 'EXAMINATION':
      return <ExaminationDashboard user={user} announcements={announcements} onLogout={handleLogout} />;
    case 'ADMIN':
      return <AdminDashboard user={user} announcements={announcements} onLogout={handleLogout} />;
    default:
      return (
        <PortalLoginView
          selectedRole={selectedPortalRole}
          onSelectRole={setSelectedPortalRole}
          onAuthenticated={setUser}
        />
      );
  }
}
