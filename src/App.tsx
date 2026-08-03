import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Sidebar } from './components/Sidebar';
import { clearSession, getStoredSession, saveSession, type AuthSession } from './lib/auth';
import { LoginPage } from './pages/LoginPage';
import { PassengerHome } from './pages/PassengerHome';
import { AgentDashboard } from './pages/DriverDashboard';
import { AdminPanel } from './pages/AdminPanel';
import { ProfilePage } from './pages/ProfilePage';
import { SupportPage } from './pages/SupportPage';

function App() {
  const [session, setSession] = useState<AuthSession | null>(() => getStoredSession());
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [expiredToast, setExpiredToast] = useState(false);
  const navigate = useNavigate();

  // Listen for session-expired events dispatched by api.ts on 401 responses
  useEffect(() => {
    const handleExpiry = () => {
      clearSession();
      setSession(null);
      setExpiredToast(true);
      navigate('/login');
      setTimeout(() => setExpiredToast(false), 5000);
    };
    window.addEventListener('skipq:session-expired', handleExpiry);
    return () => window.removeEventListener('skipq:session-expired', handleExpiry);
  }, [navigate]);

  const handleAuth = (newSession: AuthSession) => {
    saveSession(newSession);
    setSession(newSession);
    setExpiredToast(false);
    navigate('/');
  };

  const handleLogout = () => {
    clearSession();
    setSession(null);
    navigate('/login');
  };

  if (!session) {
    return (
      <>
        {expiredToast && (
          <div style={{
            position: 'fixed', top: 20, left: '50%', transform: 'translateX(-50%)',
            background: 'var(--danger)', color: '#fff', padding: '12px 24px',
            borderRadius: 10, fontWeight: 600, zIndex: 9999, boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
            fontSize: 14, whiteSpace: 'nowrap'
          }}>
            ⚠️ Your session expired. Please log in again.
          </div>
        )}
        <Routes>
          <Route path="/login" element={<LoginPage onAuth={handleAuth} />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </>
    );
  }

  return (
    <div className="app-layout">
      <div className="mobile-header">
        <button className="mobile-menu-btn" onClick={() => setSidebarOpen(true)}>☰</button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="/logo.png" alt="SkipQ" style={{ width: 28, height: 28, objectFit: 'contain' }} />
          <span className="font-bold" style={{ fontFamily: 'var(--font-heading)', fontSize: 17 }}>SkipQ</span>
        </div>
        <div style={{ width: 40 }} />
      </div>
      <Sidebar
        session={session}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={handleLogout}
      />
      <main className="main-content">
        <div className="main-content-inner">
          <Routes>
            {/* Role-based home */}
            <Route path="/" element={
              session.role === 'super_admin' ? <AdminPanel session={session} /> :
              session.role === 'agent' ? <AgentDashboard session={session} /> :
              <PassengerHome session={session} mode="home" />
            } />
            
            {/* Passenger routes */}
            <Route path="/bookings" element={
              session.role === 'super_admin' ? <AdminPanel session={session} initialTab="bookings" /> :
              <PassengerHome session={session} mode="bookings" />
            } />
            
            {/* Admin routes */}
            <Route path="/users" element={<AdminPanel session={session} initialTab="users" />} />
            <Route path="/fleet" element={<AdminPanel session={session} initialTab="fleet" />} />
            <Route path="/tickets" element={<AdminPanel session={session} initialTab="tickets" />} />
            
            {/* Shared routes */}
            <Route path="/support" element={<SupportPage session={session} />} />
            <Route path="/profile" element={<ProfilePage session={session} onLogout={handleLogout} />} />
            
            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default App;
