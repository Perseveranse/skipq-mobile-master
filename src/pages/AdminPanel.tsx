import { useEffect, useState } from 'react';
import { requestJson } from '../lib/api';
import type { AuthSession } from '../lib/auth';
import { StatCard } from '../components/StatCard';
import { DataTable } from '../components/DataTable';

export function AdminPanel({ session, initialTab = 'overview' }: { session: AuthSession; initialTab?: string }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  // Sync tab when navigating via sidebar (React reuses the same component
  // instance across routes, so useState(initialTab) only fires once on mount)
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [stats, setStats] = useState<any>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [buses, setBuses] = useState<any[]>([]);
  const [journeys, setJourneys] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [chartData, setChartData] = useState<any[]>([]);
  const [systemState, setSystemState] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Global fare
  const [globalFareInput, setGlobalFareInput] = useState<string>('70');

  // Staff provisioning
  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState<'agent' | 'super_admin' | 'passenger'>('agent');

  // Announcement
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [announcementNote, setAnnouncementNote] = useState('');

  // Super Admin Car Transfer Modal State
  // Super Admin Route Creation & Fare Pricing State
  const [showNewRouteModal, setShowNewRouteModal] = useState(false);
  const [newRouteForm, setNewRouteForm] = useState({
    origin: '',
    destination: '',
    departureTime: '',
    estimatedArrival: '',
    fare: '',
    notes: '',
  });

  const [editFareJourneyModal, setEditFareJourneyModal] = useState<any | null>(null);
  const [newFareInput, setNewFareInput] = useState<string>('');

  // ── Move Passenger / Seat Swap State ──
  const [transferModalBooking, setTransferModalBooking] = useState<any | null>(null);
  const [transferMode, setTransferMode] = useState<'transfer' | 'swap'>('transfer');
  const [targetBusId, setTargetBusId] = useState<string>('');
  const [targetSeatNumber, setTargetSeatNumber] = useState<string>('');
  const [swapPartnerBookingId, setSwapPartnerBookingId] = useState<string>('');
  const [transferReason, setTransferReason] = useState<string>('Unconfirmed by field agent (No-show / ready passenger swap)');
  const [transferLoading, setTransferLoading] = useState<boolean>(false);

  const tabs = [
    { id: 'overview',       label: '📊',  fullLabel: 'Overview' },
    { id: 'routes',         label: '📍',  fullLabel: 'Master Routes' },
    { id: 'fleet',          label: '🚌',  fullLabel: 'Fleet & Queues' },
    { id: 'bookings',       label: '🎫',  fullLabel: 'Bookings Ledger' },
    { id: 'users',          label: '👑',  fullLabel: 'Staff & Roles' },
    { id: 'announcements',  label: '📢',  fullLabel: 'System Alerts' },
    { id: 'tickets',        label: '🎧',  fullLabel: 'Support Desk' },
  ];

  useEffect(() => { fetchData(); }, [activeTab]);

  const flashSuccess = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(''), 4000);
  };

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      if (activeTab === 'overview') {
        const [sRes, bRes, cRes, syRes] = await Promise.all([
          requestJson<any>('/admin/stats'),
          requestJson<any>('/admin/bookings'),
          requestJson<any>('/admin/bookings-chart').catch(() => ({ chart: [] })),
          requestJson<any>('/admin/system-state').catch(() => ({ state: null })),
        ]);
        setStats(sRes);
        if (sRes?.globalFare) setGlobalFareInput(String(sRes.globalFare));
        setBookings(bRes.bookings || []);
        setChartData((cRes as any).chart || []);
        setSystemState(syRes.state);
        setAnnouncementMessage(syRes.state?.agentMessage || '');
        setAnnouncementNote(syRes.state?.agentNote || '');
      } else if (activeTab === 'routes') {
        const res = await requestJson<any>('/admin/journeys');
        setJourneys(res.journeys || []);
      } else if (activeTab === 'bookings') {
        const res = await requestJson<any>('/admin/bookings');
        setBookings(res.bookings || []);
      } else if (activeTab === 'users') {
        const res = await requestJson<any>('/admin/users');
        setUsers(res.users || []);
      } else if (activeTab === 'fleet') {
        const res = await requestJson<any>('/admin/buses');
        setBuses(res.buses || []);
      } else if (activeTab === 'tickets') {
        const res = await requestJson<any>('/admin/tickets');
        setTickets(res.tickets || []);
      } else if (activeTab === 'announcements') {
        const res = await requestJson<any>('/admin/system-state');
        setSystemState(res.state);
        setAnnouncementMessage(res.state?.agentMessage || '');
        setAnnouncementNote(res.state?.agentNote || '');
      }
    } catch (err: any) {
      setError('Failed to load: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  /* ── Handlers ── */
  const handleSaveFare = async () => {
    const val = Number(globalFareInput);
    if (!val || val <= 0) { setError('Enter a valid fare amount.'); return; }
    setError('');
    try {
      await requestJson('/admin/system-state', { method: 'PATCH', body: JSON.stringify({ fare: val }) });
      flashSuccess(`✓ Global default fare updated to GHS ${val}.`);
      fetchData();
    } catch (err: any) { setError(err.message); }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffPhone.trim()) { setError('Phone number is required.'); return; }
    setError('');
    try {
      const res = await requestJson<any>('/admin/users', {
        method: 'POST',
        body: JSON.stringify({ phone: staffPhone.trim(), role: staffRole }),
      });
      flashSuccess(res.message || 'Staff account provisioned!');
      setStaffPhone('');
      setStaffFormOpen(false);
      fetchData();
    } catch (err: any) { setError(err.message); }
  };

  const handleDeleteUser = async (row: any) => {
    if (!window.confirm(`Delete user ${row.phone}?`)) return;
    try {
      await requestJson(`/admin/users/${row.id}`, { method: 'DELETE' });
      flashSuccess('User deleted.');
      fetchData();
    } catch (err: any) { setError(err.message); }
  };

  const handleDeleteBus = async (row: any) => {
    if (!window.confirm(`Delete bus "${row.name}"?`)) return;
    try {
      await requestJson(`/admin/buses/${row.id}`, { method: 'DELETE' });
      flashSuccess('Bus deleted.');
      fetchData();
    } catch (err: any) { setError(err.message); }
  };

  const handleTransferPassenger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferModalBooking || !targetBusId || !targetSeatNumber) return;
    setError('');
    try {
      const res = await requestJson<any>(`/admin/bookings/${transferModalBooking.id}/reassign`, {
        method: 'PATCH',
        body: JSON.stringify({
          targetBusId: Number(targetBusId),
          seatNumber: Number(targetSeatNumber),
        }),
      });
      flashSuccess(res.message || 'Passenger reassigned successfully!');
      setTransferModalBooking(null);
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to reassign passenger.');
    }
  };

  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRouteForm.origin || !newRouteForm.destination || !newRouteForm.departureTime || !newRouteForm.fare) {
      setError('Origin, Destination, Departure Time, and Fare Price are required.');
      return;
    }
    const fareVal = Number(newRouteForm.fare);
    if (isNaN(fareVal) || fareVal <= 0) {
      setError('Fare price must be a valid positive number.');
      return;
    }
    setError('');
    try {
      const res = await requestJson<any>('/admin/journeys', {
        method: 'POST',
        body: JSON.stringify({
          origin: newRouteForm.origin,
          destination: newRouteForm.destination,
          departureTime: new Date(newRouteForm.departureTime).toISOString(),
          estimatedArrival: newRouteForm.estimatedArrival ? new Date(newRouteForm.estimatedArrival).toISOString() : null,
          fare: fareVal,
          notes: newRouteForm.notes || null,
        }),
      });
      flashSuccess(`✓ Route ${res.journey.origin} → ${res.journey.destination} created with fare GHS ${res.journey.fare}!`);
      setShowNewRouteModal(false);
      setNewRouteForm({ origin: '', destination: '', departureTime: '', estimatedArrival: '', fare: '', notes: '' });
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to create route');
    }
  };

  const handleUpdateRouteFare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editFareJourneyModal || !newFareInput) return;
    const val = Number(newFareInput);
    if (isNaN(val) || val <= 0) {
      setError('Enter a valid positive fare amount.');
      return;
    }
    setError('');
    try {
      const res = await requestJson<any>(`/admin/journeys/${editFareJourneyModal.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fare: val }),
      });
      flashSuccess(res.message || 'Route fare updated successfully!');
      setEditFareJourneyModal(null);
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to update route fare');
    }
  };

  const handleDeleteJourney = async (jId: string) => {
    if (!window.confirm('Delete this route?')) return;
    try {
      await requestJson(`/agent/journeys/${jId}`, { method: 'DELETE' });
      flashSuccess('Route deleted.');
      fetchData();
    } catch (err: any) { setError(err.message); }
  };

  const handleActivateNext = async () => {
    try {
      await requestJson('/bus-state/activate-next', { method: 'POST' });
      flashSuccess('Next bus activated!');
      fetchData();
    } catch (err: any) { setError(err.message); }
  };

  const handleSaveAnnouncement = async () => {
    try {
      await requestJson('/admin/system-state', {
        method: 'PATCH',
        body: JSON.stringify({ agentMessage: announcementMessage, agentNote: announcementNote }),
      });
      flashSuccess('Announcement broadcast sent.');
    } catch (err: any) { setError(err.message); }
  };

  const handleUpdateTicket = async (id: string, status: string, adminNote: string) => {
    try {
      await requestJson(`/admin/tickets/${id}`, { method: 'PATCH', body: JSON.stringify({ status, adminNote }) });
      flashSuccess('Ticket updated.');
      fetchData();
    } catch (err: any) { setError(err.message); }
  };

  const handleTransferBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferModalBooking) return;
    setTransferLoading(true);
    setError('');
    try {
      if (transferMode === 'swap') {
        if (!swapPartnerBookingId) throw new Error('Please select a passenger to swap seats with.');
        const res = await requestJson<any>('/admin/bookings/swap', {
          method: 'POST',
          body: JSON.stringify({
            bookingAId: transferModalBooking.id,
            bookingBId: swapPartnerBookingId,
            reason: transferReason,
          }),
        });
        flashSuccess(res.message || 'Seats swapped successfully!');
      } else {
        if (!targetBusId) throw new Error('Please select a target vehicle.');
        const res = await requestJson<any>(`/admin/bookings/${transferModalBooking.id}/move`, {
          method: 'POST',
          body: JSON.stringify({
            targetBusId: Number(targetBusId),
            targetSeatNumber: targetSeatNumber ? Number(targetSeatNumber) : undefined,
            reason: transferReason,
          }),
        });
        flashSuccess(res.message || 'Passenger successfully moved to new vehicle!');
      }
      setTransferModalBooking(null);
      setTargetSeatNumber('');
      setSwapPartnerBookingId('');
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to complete passenger update');
    } finally {
      setTransferLoading(false);
    }
  };

  /* ── Column Definitions ── */
  const bookingCols = [
    { key: 'phone', label: 'Passenger' },
    { key: 'busId', label: 'Car / Bus', render: (v: number) => <strong>Bus #{v}</strong> },
    { key: 'seatNumber', label: 'Seat', render: (v: number) => v ? <strong style={{ color: 'var(--accent)' }}>#{v}</strong> : <span style={{ color: 'var(--text-muted)' }}>—</span> },
    { key: 'status', label: 'Status', render: (v: string) => <span className={`badge ${v === 'confirmed' ? 'badge-success' : v === 'boarded' ? 'badge-info' : v === 'missed_bus' ? 'badge-danger' : 'badge-neutral'}`}>{v}</span> },
    { key: 'paymentStatus', label: 'Payment', render: (v: string) => <span className={`badge ${v === 'paid' ? 'badge-success' : v === 'rebooked_free' ? 'badge-info' : 'badge-warning'}`}>{v}</span> },
    { key: 'createdAt', label: 'Date', render: (v: string) => new Date(v).toLocaleDateString('en-GH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) },
  ];

  const userCols = [
    { key: 'phone', label: 'Phone' },
    { key: 'name', label: 'Name', render: (v: string) => v || <span style={{ color: 'var(--text-muted)' }}>—</span> },
    {
      key: 'role', label: 'Role',
      render: (v: string) => (
        <span className={`badge ${v === 'super_admin' ? 'badge-warning' : v === 'agent' ? 'badge-info' : 'badge-neutral'}`}>
          {v === 'super_admin' ? '👑 SUPER ADMIN' : v === 'agent' ? '👮 FIELD AGENT' : '👤 PASSENGER'}
        </span>
      )
    },
    { key: 'createdAt', label: 'Joined', render: (v: string) => new Date(v).toLocaleDateString('en-GH') },
  ];

  const routeCols = [
    { key: 'origin', label: 'From' },
    { key: 'destination', label: 'To' },
    { key: 'departureTime', label: 'Departs', render: (v: string) => new Date(v).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' }) },
    { key: 'fare', label: 'Fare', render: (v: number) => `GHS ${v || stats?.globalFare || 70}` },
    { key: 'bookedCount', label: '🧑 Booked', render: (v: number) => v || 0 },
    { key: 'busCount', label: '🚌 Buses', render: (v: number) => v || 0 },
    { key: 'status', label: 'Status', render: (v: string) => <span className={`badge ${v === 'active' ? 'badge-success' : 'badge-neutral'}`}>{v}</span> },
  ];

  const fleetCols = [
    { key: 'name', label: 'Bus / Plate', render: (v: string, r: any) => <strong>{v || `${r.carType ?? 'Bus'}`}</strong> },
    { key: 'driver', label: 'Driver', render: (v: string) => v || <span className="text-muted">Unassigned</span> },
    { key: 'seatsLeft', label: 'Seats', render: (v: number, r: any) => `${v ?? '—'} / ${r.totalSeats ?? '—'}` },
    { key: 'status', label: 'Status', render: (v: string) => <span className={`badge ${v === 'ACTIVE' ? 'badge-success' : 'badge-warning'}`}>{v}</span> },
    { key: 'sortOrder', label: 'Queue', render: (v: number) => <span style={{ color: 'var(--accent)', fontWeight: 800 }}>#{v}</span> },
  ];

  const maxCount = Math.max(...chartData.map((d: any) => Number(d.count)), 1);

  const downloadCsv = (data: any[], filename: string) => {
    if (!data.length) return;
    const headers = Object.keys(data[0]);
    const rows = data.map(row => headers.map(h => {
      const val = row[h] === null || row[h] === undefined ? '' : String(row[h]);
      return val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
    }).join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    Object.assign(document.createElement('a'), { href: url, download: filename }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fade-in">

      {/* ── Header Banner ── */}
      <div className="admin-header-banner">
        <div className="page-eyebrow">Enterprise Administration</div>
        <h1>⚡ Super Admin Command Center</h1>
        <p style={{ color: 'rgba(255,255,255,0.75)', marginTop: 6, fontSize: 14 }}>
          Logged in as <strong style={{ color: 'var(--yellow-400)' }}>{session?.name || session?.phone}</strong>
          &nbsp;·&nbsp; Full system access granted
        </p>
      </div>

      {/* ── Tab Navigation ── */}
      <div className="tab-bar mb-24">
        {tabs.map(t => (
          <button key={t.id} className={`tab ${activeTab === t.id ? 'active' : ''}`} onClick={() => setActiveTab(t.id)}>
            <span>{t.label}</span>
            <span>{t.fullLabel}</span>
          </button>
        ))}
      </div>

      {/* ── Alerts ── */}
      {error   && <div className="alert alert-danger mb-16">⚠️ {error}</div>}
      {success && <div className="alert alert-success mb-16">{success}</div>}

      {loading ? (
        <div style={{ padding: '80px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>⏳</div>
          <div style={{ fontWeight: 700 }}>Loading module data…</div>
        </div>
      ) : (
        <>
          {/* ================================================= */}
          {/* 1. EXECUTIVE OVERVIEW                             */}
          {/* ================================================= */}
          {activeTab === 'overview' && (
            <div>
              {/* KPI Grid */}
              <div className="stat-grid mb-24">
                <StatCard icon="💰" label="Total Revenue"     value={`GHS ${(stats?.totalRevenue ?? 0).toLocaleString()}`} color="green" />
                <StatCard icon="🎫" label="Total Bookings"    value={stats?.totalBookings ?? 0}     color="red" />
                <StatCard icon="📍" label="Active Routes"     value={stats?.totalJourneys ?? 0}     color="blue" />
                <StatCard icon="🚌" label="Active Buses"      value={stats?.activeBuses ?? 0}       color="purple" />
                <StatCard icon="👥" label="Registered Users"  value={stats?.totalUsers ?? 0}        color="blue" />
                <StatCard icon="🎧" label="Open Support Tickets" value={stats?.openTickets ?? 0}    color="red" />
              </div>

              {/* Quick Control Row */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 24 }}>

                {/* Global Fare Card */}
                <div className="glass-card" style={{ border: '1px solid rgba(245,158,11,0.3)' }}>
                  <div style={{ marginBottom: 16 }}>
                    <div className="page-eyebrow" style={{ marginBottom: 4 }}>System-Wide Setting</div>
                    <h3 style={{ fontSize: 18 }}>💳 Default Ticket Fare</h3>
                    <p className="text-sm text-muted" style={{ marginTop: 4 }}>
                      Sets the baseline fare for all routes in Ghana. Field agents can override per-route.
                    </p>
                  </div>
                  <div className="fare-input-group" style={{ marginBottom: 16 }}>
                    <span className="currency-tag">GHS</span>
                    <input
                      type="number"
                      value={globalFareInput}
                      onChange={e => setGlobalFareInput(e.target.value)}
                      placeholder="70"
                    />
                  </div>
                  <button className="btn btn-primary w-full" onClick={handleSaveFare}>
                    ✓ Save Default Fare
                  </button>
                </div>

                {/* Broadcast Card */}
                <div className="glass-card">
                  <div style={{ marginBottom: 16 }}>
                    <div className="page-eyebrow" style={{ marginBottom: 4 }}>Live Broadcast</div>
                    <h3 style={{ fontSize: 18 }}>📢 Station Announcement</h3>
                    <p className="text-sm text-muted" style={{ marginTop: 4 }}>
                      Message pushed to all Field Agent dashboards instantly.
                    </p>
                  </div>
                  <div className="form-group">
                    <textarea
                      className="form-textarea"
                      style={{ minHeight: 72 }}
                      value={announcementMessage}
                      onChange={e => setAnnouncementMessage(e.target.value)}
                      placeholder="e.g. Rain delay on Accra–Kumasi corridor. Proceed with caution."
                    />
                  </div>
                  <button className="btn btn-secondary w-full" onClick={handleSaveAnnouncement}>
                    📢 Broadcast Now
                  </button>
                </div>
              </div>

              {/* Bar Chart */}
              {chartData.length > 0 && (
                <div className="glass-card mb-24">
                  <div className="glass-card-header">
                    <div>
                      <h3 style={{ marginBottom: 2 }}>Booking Activity</h3>
                      <p className="text-sm text-muted">Last 7 days · bookings per day</p>
                    </div>
                    <span className="badge badge-success">Live Data</span>
                  </div>
                  <div className="chart-bars">
                    {chartData.map((d: any) => {
                      const pct = Math.max((Number(d.count) / maxCount) * 100, 3);
                      const label = new Date(d.day).toLocaleDateString('en-GH', { weekday: 'short' });
                      return (
                        <div key={d.day} className="chart-bar-wrap">
                          <div className="chart-bar-value">{d.count}</div>
                          <div className="chart-bar" style={{ height: `${pct}%` }} />
                          <div className="chart-bar-label">{label}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Recent Bookings */}
              <div className="glass-card">
                <div className="glass-card-header mb-16">
                  <h3>Recent Bookings</h3>
                  <button className="btn btn-ghost btn-sm" onClick={() => setActiveTab('bookings')}>View All →</button>
                </div>
                <DataTable columns={bookingCols} data={bookings.slice(0, 6)} />
              </div>
            </div>
          )}

          {/* ================================================= */}
          {/* 2. MASTER ROUTES                                  */}
          {/* ================================================= */}
          {activeTab === 'routes' && (
            <div className="glass-card">
              <div className="glass-card-header mb-20">
                <div>
                  <h2 style={{ marginBottom: 4 }}>Nationwide Routes & Route-Specific Pricing</h2>
                  <p className="text-sm text-muted">Create routes, set individual route ticket prices, and update prices over time as fares change.</p>
                </div>
                <div className="flex gap-8">
                  <button className="btn btn-primary btn-sm" onClick={() => setShowNewRouteModal(true)}>
                    ＋ Schedule New Route
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    disabled={journeys.length === 0}
                    onClick={() => downloadCsv(
                      journeys.map(j => ({ id: j.id, origin: j.origin, destination: j.destination, departureTime: j.departureTime, fare: j.fare, status: j.status, booked: j.bookedCount, buses: j.busCount })),
                      `skipq-routes-${new Date().toISOString().slice(0, 10)}.csv`
                    )}
                  >
                    ⬇️ Export CSV
                  </button>
                </div>
              </div>
              <DataTable
                columns={routeCols}
                data={journeys}
                searchKeys={['origin', 'destination', 'status']}
                onRowAction={(row) => {
                  setEditFareJourneyModal(row);
                  setNewFareInput(String(row.fare || stats?.globalFare || 70));
                }}
                actionLabel="✏️ Edit Fare"
                actionVariant="btn-secondary btn-sm"
              />
            </div>
          )}

          {/* ================================================= */}
          {/* 3. FLEET & QUEUES                                 */}
          {/* ================================================= */}
          {activeTab === 'fleet' && (
            <div>
              <div className="glass-card mb-20" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '20px 24px', flexWrap: 'wrap' }}>
                <div>
                  <h2 style={{ marginBottom: 4 }}>Fleet & Vehicle Queue Master Ledger</h2>
                  <p className="text-sm text-muted">Inspect all buses across all routes — status, capacity, driver, and queue position.</p>
                </div>
                <button className="btn btn-primary btn-sm" onClick={handleActivateNext}>⚡ Activate Next Bus</button>
              </div>
              <div className="glass-card">
                <DataTable
                  columns={fleetCols}
                  data={buses}
                  searchKeys={['name', 'driver', 'status']}
                  onRowAction={handleDeleteBus}
                  actionLabel="🗑 Remove"
                  actionVariant="btn-danger btn-sm"
                />
              </div>
            </div>
          )}

          {/* ================================================= */}
          {/* 4. BOOKINGS LEDGER                               */}
          {/* ================================================= */}
          {activeTab === 'bookings' && (
            <div className="glass-card">
              <div className="glass-card-header mb-20">
                <div>
                  <h2 style={{ marginBottom: 4 }}>Financial & Bookings Ledger</h2>
                  <p className="text-sm text-muted">Full audit of all passenger tickets, seat assignments, and payment states.</p>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  disabled={bookings.length === 0}
                  onClick={() => downloadCsv(
                    bookings.map(b => ({ id: b.id, phone: b.phone, bus: b.busId, seat: b.seatNumber || '', status: b.status, payment: b.paymentStatus, date: new Date(b.createdAt).toLocaleDateString('en-GH') })),
                    `skipq-bookings-${new Date().toISOString().slice(0, 10)}.csv`
                  )}
                >
                  ⬇️ Export CSV
                </button>
              </div>
              <DataTable
                columns={bookingCols}
                data={bookings}
                searchKeys={['phone', 'status', 'paymentStatus']}
                onRowAction={(b) => {
                  setTransferModalBooking(b);
                  setTransferMode('transfer');
                  if (buses.length > 0) setTargetBusId(String(buses[0].id));
                }}
                actionLabel="🔁 Move Passenger"
                actionVariant="btn-secondary btn-sm"
              />
            </div>
          )}

          {/* ================================================= */}
          {/* 5. STAFF & ACCESS ROLES                          */}
          {/* ================================================= */}
          {activeTab === 'users' && (
            <div>
              {/* Provision Form */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 20, flexWrap: 'wrap' }}>
                <div>
                  <h2 style={{ marginBottom: 4 }}>Staff Provisioning & Role Security</h2>
                  <p className="text-sm text-muted">Grant system access to Field Agents and Super Admins by phone number.</p>
                </div>
                <button className="btn btn-primary btn-sm" onClick={() => setStaffFormOpen(!staffFormOpen)}>
                  {staffFormOpen ? '✕ Cancel' : '＋ Provision Staff Account'}
                </button>
              </div>

              {staffFormOpen && (
                <div className="provision-card">
                  <h3 style={{ marginBottom: 4, fontSize: 16 }}>👑 Provision New Staff Account</h3>
                  <p className="text-sm text-muted" style={{ marginBottom: 20 }}>
                    If the phone number exists, the role will be updated. If new, the account is created.
                  </p>
                  <form onSubmit={handleCreateStaff}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">Phone Number *</label>
                        <input
                          className="form-input"
                          placeholder="e.g. 0545776873"
                          value={staffPhone}
                          onChange={e => setStaffPhone(e.target.value)}
                          required
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">Assign Role *</label>
                        <select className="form-select" value={staffRole} onChange={e => setStaffRole(e.target.value as any)}>
                          <option value="agent">👮 Field Agent — station operations</option>
                          <option value="super_admin">👑 Super Admin — full system access</option>
                          <option value="passenger">👤 Passenger — standard user account</option>
                        </select>
                      </div>
                    </div>
                    <button type="submit" className="btn btn-primary">✓ Grant Access & Provision</button>
                  </form>
                </div>
              )}

              <div className="glass-card">
                <DataTable
                  columns={userCols}
                  data={users}
                  searchKeys={['phone', 'name', 'role']}
                  onRowAction={handleDeleteUser}
                  actionLabel="🗑 Revoke"
                  actionVariant="btn-danger btn-sm"
                />
              </div>
            </div>
          )}

          {/* ================================================= */}
          {/* 6. SYSTEM ALERTS                                  */}
          {/* ================================================= */}
          {activeTab === 'announcements' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, alignItems: 'start' }}>
              <div className="glass-card">
                <div style={{ marginBottom: 24 }}>
                  <div className="page-eyebrow">Live Communication</div>
                  <h2 style={{ marginBottom: 6 }}>📢 Broadcast System Announcements</h2>
                  <p className="text-sm text-muted">Announcements are pushed to all logged-in Field Agents and visible on passenger dashboards.</p>
                </div>

                <div className="form-group">
                  <label className="form-label">Agent Dashboard Alert Message</label>
                  <textarea
                    className="form-textarea"
                    value={announcementMessage}
                    onChange={e => setAnnouncementMessage(e.target.value)}
                    placeholder="e.g. Station alert: Heavy rain on Koforidua–Accra route. All buses proceeding safely."
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Passenger Banner Note (short)</label>
                  <input
                    className="form-input"
                    value={announcementNote}
                    onChange={e => setAnnouncementNote(e.target.value)}
                    placeholder="e.g. All buses are departing on schedule."
                  />
                </div>

                {systemState?.agentMessage && (
                  <div className="alert alert-warning" style={{ marginBottom: 16 }}>
                    <span>📢</span>
                    <div>
                      <div style={{ fontWeight: 700, marginBottom: 2 }}>Current Live Message:</div>
                      <div>{systemState.agentMessage}</div>
                    </div>
                  </div>
                )}

                <button className="btn btn-primary w-full" onClick={handleSaveAnnouncement}>
                  📢 Broadcast to All Portals
                </button>
              </div>

              {/* Right column — status & guidance */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="glass-card">
                  <div className="page-eyebrow" style={{ marginBottom: 8 }}>Current Status</div>
                  <h3 style={{ fontSize: 16, marginBottom: 12 }}>📡 Live Broadcast State</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--red-100)', fontSize: 14 }}>
                      <span style={{ color: 'var(--text-muted)' }}>Agent Alert</span>
                      <span style={{ fontWeight: 700, maxWidth: 180, textAlign: 'right', fontSize: 12 }}>
                        {systemState?.agentMessage ? systemState.agentMessage.slice(0, 40) + '…' : '—'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', fontSize: 14 }}>
                      <span style={{ color: 'var(--text-muted)' }}>Passenger Note</span>
                      <span style={{ fontWeight: 700, fontSize: 12 }}>
                        {systemState?.agentNote || '—'}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={{ background: 'var(--red-50)', border: '1px solid var(--red-200)', borderRadius: 'var(--radius-lg)', padding: '16px 20px' }}>
                  <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--red-800)', marginBottom: 8 }}>📋 Broadcast Guidelines</div>
                  <ul style={{ fontSize: 13, color: 'var(--text-muted)', paddingLeft: 18, lineHeight: 1.7 }}>
                    <li>Agent alerts appear on all field agent dashboards immediately.</li>
                    <li>Passenger notes show as a banner on the passenger home screen.</li>
                    <li>Keep messages short and clear — under 100 characters for notes.</li>
                    <li>Broadcast to clear (empty message) to remove active alerts.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* ================================================= */}
          {/* 7. SUPPORT DESK                                   */}
          {/* ================================================= */}
          {activeTab === 'tickets' && (
            <div>
              <div style={{ marginBottom: 20 }}>
                <h2 style={{ marginBottom: 4 }}>🎧 Customer Support Operations Desk</h2>
                <p className="text-sm text-muted">Incoming support requests from passengers and field agents. Resolve or escalate as needed.</p>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {tickets.length === 0 ? (
                  <div className="glass-card" style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--text-muted)' }}>
                    <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
                    <div style={{ fontWeight: 700 }}>No open support tickets</div>
                    <div className="text-sm" style={{ marginTop: 4 }}>All clear — great job keeping up!</div>
                  </div>
                ) : (
                  tickets.map((t) => (
                    <div key={t.id} className="passenger-row">
                      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                            <span style={{ fontWeight: 800, fontSize: 15 }}>{t.subject || 'Support Request'}</span>
                            <span className={`badge ${t.status === 'open' ? 'badge-warning' : t.status === 'in_progress' ? 'badge-info' : 'badge-success'}`}>
                              {t.status}
                            </span>
                          </div>
                          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>{t.message}</p>
                          <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            From: <strong>{t.phone}</strong> · {new Date(t.createdAt).toLocaleDateString('en-GH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </p>
                        </div>
                        {t.status !== 'resolved' && (
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ flexShrink: 0 }}
                            onClick={() => handleUpdateTicket(t.id, 'resolved', 'Resolved by Super Admin')}
                          >
                            ✓ Resolve
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Super Admin Schedule New Route Modal */}
      {showNewRouteModal && (
        <div className="modal-overlay" onClick={() => setShowNewRouteModal(false)}>
          <div className="modal" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>📍 Schedule New Master Route</h2>
              <button className="modal-close" onClick={() => setShowNewRouteModal(false)}>✕</button>
            </div>

            <p className="text-sm text-muted mb-16">
              Create a new corridor route and set its specific ticket fare price.
            </p>

            <form onSubmit={handleCreateRoute}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Origin City *</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Koforidua"
                    value={newRouteForm.origin}
                    onChange={e => setNewRouteForm({ ...newRouteForm, origin: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Destination City *</label>
                  <input
                    className="form-input"
                    placeholder="e.g. Kumasi"
                    value={newRouteForm.destination}
                    onChange={e => setNewRouteForm({ ...newRouteForm, destination: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Departure Time *</label>
                  <input
                    type="datetime-local"
                    className="form-input"
                    value={newRouteForm.departureTime}
                    onChange={e => setNewRouteForm({ ...newRouteForm, departureTime: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Estimated Arrival</label>
                  <input
                    type="datetime-local"
                    className="form-input"
                    value={newRouteForm.estimatedArrival}
                    onChange={e => setNewRouteForm({ ...newRouteForm, estimatedArrival: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group mb-16">
                <label className="form-label">Route Ticket Fare Price (GHS) *</label>
                <div className="fare-input-group">
                  <span className="currency-tag">GHS</span>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    placeholder="e.g. 120"
                    value={newRouteForm.fare}
                    onChange={e => setNewRouteForm({ ...newRouteForm, fare: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-group mb-20">
                <label className="form-label">Route Notes / Special Instructions</label>
                <input
                  className="form-input"
                  placeholder="e.g. Non-stop express service via VIP Terminal"
                  value={newRouteForm.notes}
                  onChange={e => setNewRouteForm({ ...newRouteForm, notes: e.target.value })}
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setShowNewRouteModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">✓ Create Route with Fare</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Super Admin Update Route Fare Modal */}
      {editFareJourneyModal && (
        <div className="modal-overlay" onClick={() => setEditFareJourneyModal(null)}>
          <div className="modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>✏️ Update Route Ticket Price</h2>
              <button className="modal-close" onClick={() => setEditFareJourneyModal(null)}>✕</button>
            </div>

            <p className="text-sm text-muted mb-16">
              Adjust the ticket fare for route <strong>{editFareJourneyModal.origin} → {editFareJourneyModal.destination}</strong>.
            </p>

            <form onSubmit={handleUpdateRouteFare}>
              <div className="form-group mb-20">
                <label className="form-label">New Route Ticket Price (GHS) *</label>
                <div className="fare-input-group">
                  <span className="currency-tag">GHS</span>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    value={newFareInput}
                    onChange={e => setNewFareInput(e.target.value)}
                    placeholder="e.g. 120"
                    required
                  />
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setEditFareJourneyModal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">✓ Save New Route Price</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Super Admin Move Passenger & Seat Swap Modal */}
      {transferModalBooking && (
        <div className="modal-overlay" onClick={() => setTransferModalBooking(null)}>
          <div className="modal" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>🔁 Move Passenger / Swap Seats</h2>
              <button className="modal-close" onClick={() => setTransferModalBooking(null)}>✕</button>
            </div>

            {/* Mode Switcher */}
            <div style={{ display: 'flex', gap: 8, background: 'var(--red-900)', padding: 4, borderRadius: 10, marginBottom: 16 }}>
              <button
                type="button"
                style={{
                  flex: 1, padding: '8px 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, border: 'none', cursor: 'pointer',
                  background: transferMode === 'transfer' ? '#ffffff' : 'transparent',
                  color: transferMode === 'transfer' ? 'var(--red-900)' : '#ffffff',
                }}
                onClick={() => setTransferMode('transfer')}
              >
                🚐 Move to Another Vehicle / Open Seat
              </button>
              <button
                type="button"
                style={{
                  flex: 1, padding: '8px 12px', borderRadius: 8, fontSize: 13, fontWeight: 700, border: 'none', cursor: 'pointer',
                  background: transferMode === 'swap' ? '#ffffff' : 'transparent',
                  color: transferMode === 'swap' ? 'var(--red-900)' : '#ffffff',
                }}
                onClick={() => setTransferMode('swap')}
              >
                ⇄ Swap Seats with Ready Passenger
              </button>
            </div>

            <div style={{ background: 'var(--accent-soft)', border: '1px solid rgba(185,28,28,0.18)', borderRadius: 10, padding: '12px 14px', marginBottom: 18 }}>
              <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--text-primary)' }}>
                Passenger A: {transferModalBooking.phone}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                Currently assigned to <strong>Bus #{transferModalBooking.busId}</strong> · Seat <strong>#{transferModalBooking.seatNumber || 'Unassigned'}</strong> · Status: <span style={{ textTransform: 'uppercase', fontWeight: 700 }}>{transferModalBooking.status}</span>
              </div>
            </div>

            <form onSubmit={handleTransferBooking}>
              {transferMode === 'transfer' ? (
                <>
                  <div className="form-group mb-16">
                    <label className="form-label">Target Vehicle / Bus *</label>
                    <select
                      className="form-input"
                      value={targetBusId}
                      onChange={e => setTargetBusId(e.target.value)}
                      required
                    >
                      <option value="">Select destination vehicle...</option>
                      {buses.map(b => (
                        <option key={b.id} value={b.id} disabled={b.seatsLeft <= 0 && b.id !== transferModalBooking.busId}>
                          {b.name} ({b.carNumber || 'No plate'}) · {b.seatsLeft} seats left · [{b.status}]
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group mb-16">
                    <label className="form-label">Target Seat Number (Optional — leave blank for auto-assignment)</label>
                    <input
                      type="number"
                      min="1"
                      className="form-input"
                      placeholder="e.g. 5 (or leave blank to auto-pick next empty seat)"
                      value={targetSeatNumber}
                      onChange={e => setTargetSeatNumber(e.target.value)}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="form-group mb-16">
                    <label className="form-label">Select Passenger B to Swap Seats With *</label>
                    <select
                      className="form-input"
                      value={swapPartnerBookingId}
                      onChange={e => setSwapPartnerBookingId(e.target.value)}
                      required
                    >
                      <option value="">Choose a passenger / seat to swap with...</option>
                      {bookings
                        .filter(b => b.id !== transferModalBooking.id && b.status !== 'cancelled')
                        .map(b => (
                          <option key={b.id} value={b.id}>
                            {b.phone} (Bus #{b.busId}, Seat #{b.seatNumber || 'TBA'}) — [{b.status.toUpperCase()}]
                          </option>
                        ))}
                    </select>
                  </div>

                  {swapPartnerBookingId && (() => {
                    const partner = bookings.find(b => b.id === swapPartnerBookingId);
                    if (!partner) return null;
                    return (
                      <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#166534' }}>
                        <strong>⇄ Swap Preview:</strong><br />
                        • <strong>{transferModalBooking.phone}</strong> takes Bus #{partner.busId} (Seat #{partner.seatNumber || 'TBA'})<br />
                        • <strong>{partner.phone}</strong> takes Bus #{transferModalBooking.busId} (Seat #{transferModalBooking.seatNumber || 'TBA'})
                      </div>
                    );
                  })()}
                </>
              )}

              <div className="form-group mb-20">
                <label className="form-label">Reason / Notes</label>
                <select
                  className="form-input"
                  value={transferReason}
                  onChange={e => setTransferReason(e.target.value)}
                >
                  <option value="Passenger unconfirmed / not present (swapped with ready passenger)">Passenger unconfirmed / not present (swapped with ready passenger)</option>
                  <option value="Passenger requested vehicle change">Passenger requested vehicle change</option>
                  <option value="Vehicle breakdown / Fleet maintenance">Vehicle breakdown / Fleet maintenance</option>
                  <option value="Administrative rebalancing">Administrative rebalancing</option>
                </select>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setTransferModalBooking(null)} disabled={transferLoading}>
                  ✕ Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={transferLoading || (transferMode === 'transfer' ? !targetBusId : !swapPartnerBookingId)}
                >
                  {transferLoading ? 'Processing...' : transferMode === 'swap' ? '⇄ Confirm Seat Swap' : '🔁 Confirm Move Passenger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
