import { useEffect, useState } from 'react';
import { requestJson } from '../lib/api';
import type { AuthSession } from '../lib/auth';
import { saveSession } from '../lib/auth';

export function ProfilePage({ session, onLogout }: { session: AuthSession; onLogout: () => void }) {
  const [bookingsCount, setBookingsCount] = useState(0);
  const [ticketsCount, setTicketsCount] = useState(0);
  const [name, setName] = useState(session?.name || '');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [bRes, tRes, meRes] = await Promise.all([
          requestJson<any>('/my/bookings'),
          requestJson<any>('/support/tickets'),
          requestJson<any>('/auth/me').catch(() => ({ user: null })),
        ]);
        if (bRes.bookings) setBookingsCount(bRes.bookings.length);
        if (tRes.tickets) setTicketsCount(tRes.tickets.length);
        if (meRes?.user?.name) {
          setName(meRes.user.name);
          saveSession({ ...session, name: meRes.user.name });
        }
      } catch { /* silent */ }
    };
    fetchData();
  }, []);

  const handleSaveName = async () => {
    setSaveMsg('');
    setSaveError('');
    setSaving(true);
    try {
      const res = await requestJson<any>('/me', {
        method: 'PATCH',
        body: JSON.stringify({ name: name.trim() })
      });
      if (res.ok) {
        setSaveMsg('Name updated successfully!');
        saveSession({ ...session, name: name.trim() });
      }
    } catch (err: any) {
      setSaveError(err.message || 'Failed to update name.');
    } finally {
      setSaving(false);
    }
  };

  const getInitials = (fullName: string, fallbackPhone: string) => {
    if (fullName && fullName.trim()) {
      const parts = fullName.trim().split(' ');
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return parts[0].slice(0, 2).toUpperCase();
    }
    return (fallbackPhone || 'SQ').slice(-2).toUpperCase();
  };

  const initials = getInitials(name, session?.phone || '');
  const roleLabel =
    session?.role === 'super_admin' ? 'Super Admin' :
    session?.role === 'agent' ? 'Field Agent' : 'Passenger';

  const roleBadgeClass =
    session?.role === 'super_admin' ? 'badge badge-danger' :
    session?.role === 'agent' ? 'badge badge-warning' : 'badge badge-info';

  return (
    <div className="fade-in" style={{ width: '100%' }}>
      {/* Page Header */}
      <div className="page-header mb-24">
        <div className="page-eyebrow">👋 Account</div>
        <h1>Hi{name ? `, ${name.split(' ')[0]}` : ''}!</h1>
        <p>Manage your personal information and account settings.</p>
      </div>

      {/* Two-column layout */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '320px 1fr',
        gap: 24,
        alignItems: 'start',
      }}>

        {/* ── Left Column — Avatar & Stats ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

          {/* Avatar card */}
          <div className="glass-card" style={{ textAlign: 'center', padding: '32px 24px' }}>
            {/* Avatar circle */}
            <div style={{
              width: 100, height: 100,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--red-500), var(--red-800))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: 800, fontSize: 34, color: '#ffffff',
              margin: '0 auto 16px',
              boxShadow: '0 8px 30px rgba(185,28,28,0.35), 0 0 0 4px rgba(220,38,38,0.1)',
              letterSpacing: '-0.02em',
            }}>
              {initials}
            </div>

            <h2 style={{ fontSize: 22, marginBottom: 6, color: 'var(--text-primary)' }}>
              {name || 'SkipQ Member'}
            </h2>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
              📱 {session?.phone}
            </div>
            <span className={roleBadgeClass} style={{ fontSize: 12, padding: '5px 14px' }}>
              {roleLabel}
            </span>
          </div>

          {/* Stats card */}
          <div className="glass-card" style={{ padding: '20px 24px' }}>
            <div style={{
              fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
              letterSpacing: '0.10em', color: 'var(--red-700)', marginBottom: 16,
            }}>
              Activity
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              {[
                { value: bookingsCount, label: 'Bookings', icon: '🎟️' },
                { value: ticketsCount, label: 'Tickets', icon: '📋' },
              ].map(({ value, label, icon }) => (
                <div key={label} style={{
                  background: 'var(--red-50)',
                  border: '1px solid var(--red-100)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '14px 12px',
                  textAlign: 'center',
                }}>
                  <div style={{ fontSize: 20, marginBottom: 4 }}>{icon}</div>
                  <div style={{
                    fontSize: 28, fontWeight: 800,
                    color: 'var(--red-700)', lineHeight: 1,
                    fontFamily: 'var(--font-heading)', marginBottom: 4,
                  }}>
                    {value}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                    {label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Logout button */}
          <button className="btn btn-danger w-full" onClick={onLogout}
            style={{ padding: '13px', fontSize: 14, marginTop: 4 }}>
            🚪 Sign Out
          </button>
        </div>

        {/* ── Right Column — Edit & Details ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Edit Name */}
          <div className="glass-card">
            <h3 style={{ marginBottom: 4, fontSize: 17 }}>✏️ Edit Full Name</h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20 }}>
              Update the name displayed across your account.
            </p>
            {saveMsg && <div className="alert alert-success mb-12">{saveMsg}</div>}
            {saveError && <div className="alert alert-danger mb-12">{saveError}</div>}
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                className="form-input"
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="Enter your full name"
                style={{ maxWidth: '100%' }}
              />
            </div>
            <button
              className="btn btn-primary"
              onClick={handleSaveName}
              disabled={saving || !name.trim()}
            >
              {saving ? 'Saving...' : 'Save Full Name'}
            </button>
          </div>

          {/* Account Details */}
          <div className="glass-card">
            <h3 style={{ marginBottom: 4, fontSize: 17 }}>📋 Account Details</h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 20 }}>
              Your account information on record.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              {[
                { label: 'Full Name',     value: name || 'Not set',    icon: '👤' },
                { label: 'Phone Number',  value: session?.phone,       icon: '📱' },
                { label: 'Account Role',  value: roleLabel,            icon: '🏷️' },
              ].map(({ label, value, icon }, idx, arr) => (
                <div key={label} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '14px 0',
                  borderBottom: idx < arr.length - 1 ? '1px solid var(--red-100)' : 'none',
                  fontSize: 14,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{
                      width: 32, height: 32, borderRadius: 8,
                      background: 'var(--red-50)', border: '1px solid var(--red-100)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 15, flexShrink: 0,
                    }}>{icon}</span>
                    <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{label}</span>
                  </div>
                  <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{value}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Security notice */}
          <div style={{
            background: 'var(--red-50)', border: '1px solid var(--red-200)',
            borderRadius: 'var(--radius-lg)', padding: '16px 20px',
            display: 'flex', gap: 12, alignItems: 'flex-start',
          }}>
            <span style={{ fontSize: 20, flexShrink: 0 }}>🔒</span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--red-800)', marginBottom: 4 }}>
                Account Security
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                Your phone number is your unique login identifier and cannot be changed. Contact support if you need assistance.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Responsive: single column on small screens */}
      <style>{`
        @media (max-width: 768px) {
          .profile-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
