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

  return (
    <div className="fade-in" style={{ maxWidth: 520, margin: '0 auto' }}>
      <div className="page-header mb-24">
        <div className="page-eyebrow">Account</div>
        <h1>My Profile</h1>
      </div>

      {/* Avatar + Stats */}
      <div className="glass-card flex flex-col items-center mb-20">
        <div style={{
          width: 80, height: 80,
          borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--accent), var(--accent-strong))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 800, fontSize: 28, color: '#000',
          marginBottom: 16, boxShadow: '0 8px 24px var(--accent-glow)'
        }}>
          {initials}
        </div>
        <h2 style={{ marginBottom: 4 }}>{name || 'SkipQ Member'}</h2>
        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>📱 {session?.phone}</div>
        <span className="badge badge-info mb-16">{roleLabel}</span>

        <div className="w-full flex justify-around" style={{ borderTop: '1px solid var(--border-glass)', paddingTop: 16 }}>
          <div className="text-center">
            <span className="block font-bold" style={{ fontSize: 24 }}>{bookingsCount}</span>
            <span className="text-sm text-muted">Bookings</span>
          </div>
          <div className="text-center">
            <span className="block font-bold" style={{ fontSize: 24 }}>{ticketsCount}</span>
            <span className="text-sm text-muted">Tickets</span>
          </div>
        </div>
      </div>

      {/* Edit Name */}
      <div className="glass-card mb-20">
        <h3 style={{ marginBottom: 16 }}>✏️ Edit Full Name</h3>
        {saveMsg && <div className="alert alert-success mb-12">{saveMsg}</div>}
        {saveError && <div className="alert alert-danger mb-12">{saveError}</div>}
        <div className="form-group">
          <label className="form-label">Full Name</label>
          <input
            className="form-input"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Enter your full name"
          />
        </div>
        <button className="btn btn-primary" onClick={handleSaveName} disabled={saving || !name.trim()}>
          {saving ? 'Saving...' : 'Save Full Name'}
        </button>
      </div>

      {/* Account Info */}
      <div className="glass-card mb-20">
        <h3 style={{ marginBottom: 16 }}>📋 Account Details</h3>
        <div className="flex flex-col gap-12">
          {[
            { label: 'Full Name', value: name || 'Not set' },
            { label: 'Phone Number', value: session?.phone },
            { label: 'Account Role', value: roleLabel },
          ].map(({ label, value }) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 12, borderBottom: '1px solid var(--border-glass)', fontSize: 14 }}>
              <span className="text-muted">{label}</span>
              <span style={{ fontWeight: 600 }}>{value}</span>
            </div>
          ))}
        </div>
      </div>

      <button className="btn btn-danger w-full" onClick={onLogout}>
        🚪 Logout
      </button>
    </div>
  );
}
