import { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Eye,
  Sliders,
  History,
  Trash2,
  ShieldAlert,
  LogOut,
} from 'lucide-react';
import { apiRequest } from './api/client';
import LoginView from './components/LoginView';
import PrivacyXRay from './components/PrivacyXRay';
import ConsentSimulator from './components/ConsentSimulator';
import PrivacyTimeMachine from './components/PrivacyTimeMachine';
import DeletionEngine from './components/DeletionEngine';
import SecurityCanary from './components/SecurityCanary';

const TABS = [
  { id: 'xray', label: 'Privacy X-Ray', icon: Eye },
  { id: 'consent', label: 'Consent Simulator', icon: Sliders },
  { id: 'timeline', label: 'Time Machine', icon: History },
  { id: 'deletion', label: 'Data Deletion', icon: Trash2 },
  { id: 'security', label: 'Canary & Shadow', icon: ShieldAlert },
];

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('xray');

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

  const handleLogout = () => {
    localStorage.removeItem('ownly_token');
    setUser(null);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9F8F6] text-xs text-[#5C5B57]">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    return <LoginView onLogin={setUser} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F8F6] text-[#141413]">
      <header className="border-b border-[#E2DFD7] bg-white px-6 md:px-10 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-[#1B4332]" strokeWidth={1.75} />
          <span className="font-semibold tracking-tight text-sm uppercase">OWNLY</span>
          <span className="hidden sm:inline-block text-xs text-[#5C5B57] border-l border-[#E2DFD7] pl-3">
            Your Data. Your Rights. Your Control.
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-xs font-medium">{user.fullName}</p>
            <p className="text-[11px] font-mono text-[#5C5B57] uppercase">{user.role}</p>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 border border-[#E2DFD7] hover:border-[#141413] text-[#5C5B57] hover:text-[#141413] cursor-pointer"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <nav className="border-b border-[#E2DFD7] bg-[#F1EFEA] px-6 md:px-10 flex overflow-x-auto gap-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 text-xs font-medium flex items-center gap-2 border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'border-[#1B4332] text-[#1B4332] bg-[#F9F8F6]'
                  : 'border-transparent text-[#5C5B57] hover:text-[#141413]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 md:px-10 py-8">
        {activeTab === 'xray' && <PrivacyXRay />}
        {activeTab === 'consent' && <ConsentSimulator />}
        {activeTab === 'timeline' && <PrivacyTimeMachine />}
        {activeTab === 'deletion' && <DeletionEngine />}
        {activeTab === 'security' && <SecurityCanary user={user} />}
      </main>

      <footer className="border-t border-[#E2DFD7] px-6 md:px-10 py-4 text-[11px] text-[#5C5B57] flex flex-wrap justify-between gap-2">
        <span>Synthetic Data Demonstration • No real personal information is processed.</span>
        <span>OWNLY provides technical privacy governance and does not guarantee legal compliance.</span>
      </footer>
    </div>
  );
}
