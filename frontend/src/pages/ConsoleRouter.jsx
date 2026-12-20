import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import LoginView from '../components/LoginView';
import DashboardLayout from '../layouts/DashboardLayout';
import PrivacyXRay from '../components/PrivacyXRay';
import ConsentSimulator from '../components/ConsentSimulator';
import PrivacyTimeMachine from '../components/PrivacyTimeMachine';
import DeletionEngine from '../components/DeletionEngine';
import SecurityCanary from '../components/SecurityCanary';
import { OverviewPage } from './PlaceholderPages';
import ConsentManagementPage from './ConsentManagementPage';
import ShadowDetectorPage from './ShadowDetectorPage';

export default function ConsoleRouter() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('ownly_token');
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    apiRequest('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => localStorage.removeItem('ownly_token'))
      .finally(() => setCheckingAuth(false));
  }, []);

  const handleLogout = async () => {
    await apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem('ownly_token');
    setUser(null);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F1E9] text-xs text-[#888A80]">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={setUser} />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/console.html" element={<DashboardLayout user={user} onLogout={handleLogout} />}>
          <Route index element={<OverviewPage />} />
          <Route path="consent" element={<ConsentManagementPage />} />
          <Route path="xray" element={<PrivacyXRay />} />
          <Route path="timeline" element={<PrivacyTimeMachine />} />
          <Route path="simulator" element={<ConsentSimulator />} />
          <Route path="shadow" element={<ShadowDetectorPage />} />
          <Route path="canary" element={<SecurityCanary user={user} />} />
          <Route path="erasure" element={<DeletionEngine />} />
        </Route>
        <Route path="*" element={<Navigate to="/console.html" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
