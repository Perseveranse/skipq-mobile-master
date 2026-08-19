import { useEffect, useRef, useState } from 'react';
import { requestJson } from '../lib/api';
import type { AuthSession } from '../lib/auth';

const CAR_TYPES = ['Sprinter', 'Coaster', 'Saloon Car', 'Mini Bus', 'Standard Bus', 'Other'];

type Journey = {
  id: string;
  origin: string;
  destination: string;
  departureTime: string;
  estimatedArrival: string | null;
  fare: number | null;
  status: string;
  notes: string | null;
  agentPhone: string;
  bookingCount?: number;
  busCount?: number;
  activeBus?: any;
};

type BusDetail = {
  id: number;
  name: string;
  driver: string | null;
  journeyId: string | null;
  carNumber: string | null;
  carType: string | null;
  seatsLeft: number;
  totalSeats: number;
  status: string;
  sortOrder: number;
};

type Booking = {
  id: string;
  phone: string;
  busId: number;
  journeyId: string | null;
  status: string;
  paymentStatus: string;
  seatNumber: number | null;
  createdAt: string;
};

export function AgentDashboard({ session }: { session: AuthSession }) {
  // Navigation level: 'routes' (L1) -> 'route-detail' (L2) -> 'bus-manifest' (L3)
  const [viewLevel, setViewLevel] = useState<'routes' | 'route-detail' | 'bus-manifest'>('routes');

  // Selected items
  const [selectedJourney, setSelectedJourney] = useState<Journey | null>(null);
  const [selectedBus, setSelectedBus] = useState<BusDetail | null>(null);

  // Data
  const [journeys, setJourneys] = useState<Journey[]>([]);
  const [routeBuses, setRouteBuses] = useState<BusDetail[]>([]);
  const [routeBookings, setRouteBookings] = useState<Booking[]>([]);
  const [busBookings, setBusBookings] = useState<Booking[]>([]);
  const [routeHeadCount, setRouteHeadCount] = useState({ total: 0, boarded: 0, confirmed: 0 });
  const [busHeadCount, setBusHeadCount] = useState({ total: 0, boarded: 0, confirmed: 0 });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');

  // L1: New Route Form
  const [showNewRouteForm, setShowNewRouteForm] = useState(false);
  const [routeForm, setRouteForm] = useState({
    origin: '',
    destination: '',
    departureTime: '',
    estimatedArrival: '',
    fare: '',
    notes: '',
  });

  // L2: New Bus Form
  const [showAddBusForm, setShowAddBusForm] = useState(false);
  const [busForm, setBusForm] = useState({
    carNumber: '',
    carType: 'Sprinter',
    driver: '',
    totalSeats: '18',
  });

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetchJourneys();
    intervalRef.current = setInterval(() => {
      if (viewLevel === 'routes') fetchJourneys();
      else if (viewLevel === 'route-detail' && selectedJourney) fetchRouteDetail(selectedJourney.id);
      else if (viewLevel === 'bus-manifest' && selectedBus) fetchBusManifest(selectedBus.id);
    }, 15000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [viewLevel, selectedJourney, selectedBus]);

  // ----------------------------------------------------
  // FETCHERS
  // ----------------------------------------------------
  const fetchJourneys = async () => {
    setLoading(true);
    try {
      const res = await requestJson<any>('/agent/journeys');
      if (res.journeys) setJourneys(res.journeys);
    } catch (err: any) {
      setError(err.message || 'Failed to load journeys');
    } finally {
      setLoading(false);
    }
  };

  const fetchRouteDetail = async (journeyId: string) => {
    setLoading(true);
    try {
      const res = await requestJson<any>(`/agent/journeys/${journeyId}/detail`);
      if (res.journey) setSelectedJourney(res.journey);
      if (res.buses) setRouteBuses(res.buses);
      if (res.bookings) setRouteBookings(res.bookings);
      if (res.headCount) setRouteHeadCount(res.headCount);
    } catch (err: any) {
      setError(err.message || 'Failed to load route detail');
    } finally {
      setLoading(false);
    }
  };

  const [standbyBookings, setStandbyBookings] = useState<Booking[]>([]);

  const fetchBusManifest = async (busId: number) => {
    setLoading(true);
    try {
      const res = await requestJson<any>(`/agent/buses/${busId}/manifest`);
      if (res.bus) setSelectedBus(res.bus);
      if (res.bookings) setBusBookings(res.bookings);
      if (res.standbyBookings) setStandbyBookings(res.standbyBookings);
      if (res.headCount) setBusHeadCount(res.headCount);
    } catch (err: any) {
      setError(err.message || 'Failed to load bus manifest');
    } finally {
      setLoading(false);
    }
  };

  // ----------------------------------------------------
  // HANDLERS — LEVEL 1 (ROUTES)
  // ----------------------------------------------------
  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!routeForm.origin.trim() || !routeForm.destination.trim() || !routeForm.departureTime) {
      setError('Origin, destination, and departure time are required.');
      return;
    }
    try {
      await requestJson('/agent/journeys', {
        method: 'POST',
        body: JSON.stringify({
          origin: routeForm.origin.trim(),
          destination: routeForm.destination.trim(),
          departureTime: new Date(routeForm.departureTime).toISOString(),
          estimatedArrival: routeForm.estimatedArrival ? new Date(routeForm.estimatedArrival).toISOString() : null,
          fare: routeForm.fare ? Number(routeForm.fare) : null,
          notes: routeForm.notes.trim() || null,
        }),
      });
      setSuccess('Route created successfully! Tap it below to add buses.');
      setRouteForm({ origin: '', destination: '', departureTime: '', estimatedArrival: '', fare: '', notes: '' });
      setShowNewRouteForm(false);
      fetchJourneys();
    } catch (err: any) {
      setError(err.message || 'Failed to create route');
    } finally {
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  const handleSelectRoute = (j: Journey) => {
    setSelectedJourney(j);
    setViewLevel('route-detail');
    fetchRouteDetail(j.id);
  };

  // ----------------------------------------------------
  // HANDLERS — LEVEL 2 (BUSES ON ROUTE)
  // ----------------------------------------------------
  const handleAddBus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJourney) return;
    setError('');

    if (!busForm.carNumber.trim()) {
      setError('Car plate number is required.');
      return;
    }

    try {
      await requestJson(`/agent/journeys/${selectedJourney.id}/buses`, {
        method: 'POST',
        body: JSON.stringify({
          carNumber: busForm.carNumber.trim(),
          carType: busForm.carType,
          driver: busForm.driver.trim(),
          totalSeats: Number(busForm.totalSeats) || 18,
        }),
      });
      setSuccess(`Bus ${busForm.carNumber} added to route!`);
      setBusForm({ carNumber: '', carType: 'Sprinter', driver: '', totalSeats: '18' });
      setShowAddBusForm(false);
      fetchRouteDetail(selectedJourney.id);
    } catch (err: any) {
      setError(err.message || 'Failed to add bus to route');
    } finally {
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  const handleActivateNextBus = async () => {
    if (!selectedJourney) return;
    setError('');
    try {
      await requestJson(`/agent/journeys/${selectedJourney.id}/activate-next`, { method: 'POST' });
      setSuccess('Next bus activated!');
      fetchRouteDetail(selectedJourney.id);
    } catch (err: any) {
      setError(err.message || 'Failed to activate next bus');
    } finally {
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  const handleMarkDeparted = async () => {
    if (!selectedJourney) return;
    if (!window.confirm(`Mark "${selectedJourney.origin} → ${selectedJourney.destination}" as DEPARTED? This will close bookings and send all passengers their final status.`)) return;
    setError('');
    try {
      await requestJson(`/agent/journeys/${selectedJourney.id}/depart`, { method: 'POST' });
      setSuccess('Journey marked as departed! All confirmed passengers set to boarded.');
      fetchRouteDetail(selectedJourney.id);
    } catch (err: any) {
      setError(err.message || 'Failed to mark departure');
    } finally {
      setTimeout(() => setSuccess(''), 5000);
    }
  };

  const handleSelectBus = (b: BusDetail) => {
    setSelectedBus(b);
    setViewLevel('bus-manifest');
    fetchBusManifest(b.id);
  };

  const handleDeleteBus = async (busId: number) => {
    if (!window.confirm('Are you sure you want to remove this bus from the route?')) return;
    setError('');
    try {
      await requestJson(`/agent/buses/${busId}`, { method: 'DELETE' });
      setSuccess('Bus removed from route.');
      if (selectedJourney) fetchRouteDetail(selectedJourney.id);
    } catch (err: any) {
      setError(err.message || 'Failed to remove bus');
    } finally {
      setTimeout(() => setSuccess(''), 3000);
    }
  };

  const handleReorderBus = async (busId: number, direction: 'up' | 'down') => {
    if (!selectedJourney) return;
    setError('');
    try {
      await requestJson(`/agent/buses/${busId}/reorder`, {
        method: 'PATCH',
        body: JSON.stringify({ direction }),
      });
      fetchRouteDetail(selectedJourney.id);
    } catch (err: any) {
      setError(err.message || 'Failed to reorder bus');
    }
  };

  // ----------------------------------------------------
  // HANDLERS — LEVEL 3 (BOARDING APPROVAL)
  // ----------------------------------------------------
  const handleConfirmBoarding = async (bookingId: string, phone: string) => {
    setError('');
    try {
      await requestJson(`/agent/bookings/${bookingId}/confirm`, { method: 'POST' });
      setSuccess(`Passenger ${phone.slice(-4)} marked as boarded ✓`);
      if (selectedBus) fetchBusManifest(selectedBus.id);
      if (selectedJourney) fetchRouteDetail(selectedJourney.id);
    } catch (err: any) {
      setError(err.message || 'Failed to confirm boarding');
    } finally {
      setTimeout(() => setSuccess(''), 3000);
    }
  };

  const handleStandbyBoard = async (bookingId: string) => {
    if (!selectedBus) return;
    setError('');
    try {
      const res = await requestJson<any>(`/agent/buses/${selectedBus.id}/standby-board`, {
        method: 'POST',
        body: JSON.stringify({ bookingId }),
      });
      setSuccess(res.message || 'Standby passenger moved to current bus and boarded!');
      fetchBusManifest(selectedBus.id);
      if (selectedJourney) fetchRouteDetail(selectedJourney.id);
    } catch (err: any) {
      setError(err.message || 'Failed to board standby passenger');
    } finally {
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  const fmtTime = (dt: string) => {
    try {
      return new Date(dt).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return dt;
    }
  };

  const filteredBusBookings = busBookings.filter(b =>
    !search || b.phone.includes(search) || String(b.seatNumber || '').includes(search)
  );

  return (
    <div className="fade-in">
      {/* HEADER & BREADCRUMBS */}
      <div className="page-header mb-24">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span className="page-eyebrow">Field Supervisor</span>
          {viewLevel !== 'routes' && (
            <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              / {viewLevel === 'route-detail' ? selectedJourney?.origin + ' → ' + selectedJourney?.destination : selectedJourney?.origin + ' → ' + selectedJourney?.destination + ' / Bus #' + selectedBus?.id}
            </span>
          )}
        </div>
        <h1>
          {viewLevel === 'routes' && '📍 Today’s Routes'}
          {viewLevel === 'route-detail' && `🚐 Buses: ${selectedJourney?.origin} → ${selectedJourney?.destination}`}
          {viewLevel === 'bus-manifest' && `📋 Manifest: ${selectedBus?.name}`}
        </h1>
        <p className="text-secondary">
          {viewLevel === 'routes' && 'Step 1: Select a route or create a new route for today.'}
          {viewLevel === 'route-detail' && 'Step 2: Add available buses to this route and monitor capacity.'}
          {viewLevel === 'bus-manifest' && 'Step 3: Approve passengers as they board the bus.'}
        </p>
      </div>

      {error && <div className="alert alert-danger mb-16" onClick={() => setError('')}>{error}</div>}
      {success && <div className="alert alert-success mb-16">{success}</div>}

      {/* ========================================================= */}
      {/* LEVEL 1: ROUTES LIST & CREATION                          */}
      {/* ========================================================= */}
      {viewLevel === 'routes' && (
        <div>
          {/* Action Header */}
          <div className="flex justify-between items-center mb-20" style={{ flexWrap: 'wrap', gap: 12 }}>
            <h2 style={{ fontSize: 18, fontWeight: 800 }}>Scheduled Terminal Routes</h2>
            <span className="badge badge-warning" style={{ fontSize: 12, padding: '6px 12px' }}>
              🔒 Route Scheduling & Fare Pricing Managed by Super Admin
            </span>
          </div>

          {/* New Route Form */}
          {showNewRouteForm && (
            <div className="glass-card mb-24" style={{ border: '1px solid var(--accent)' }}>
              <h3 style={{ marginBottom: 16 }}>📍 Create New Route Today</h3>
              <form onSubmit={handleCreateRoute}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">From (Origin) *</label>
                    <input
                      className="form-input"
                      placeholder="e.g. Koforidua"
                      value={routeForm.origin}
                      onChange={e => setRouteForm(f => ({ ...f, origin: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">To (Destination) *</label>
                    <input
                      className="form-input"
                      placeholder="e.g. Accra"
                      value={routeForm.destination}
                      onChange={e => setRouteForm(f => ({ ...f, destination: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Departure Time *</label>
                    <input
                      className="form-input"
                      type="datetime-local"
                      value={routeForm.departureTime}
                      onChange={e => setRouteForm(f => ({ ...f, departureTime: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Estimated Arrival</label>
                    <input
                      className="form-input"
                      type="datetime-local"
                      value={routeForm.estimatedArrival}
                      onChange={e => setRouteForm(f => ({ ...f, estimatedArrival: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Fare (GHS)</label>
                    <input
                      className="form-input"
                      type="number"
                      placeholder="Default 70"
                      value={routeForm.fare}
                      onChange={e => setRouteForm(f => ({ ...f, fare: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Notes / Info</label>
                    <input
                      className="form-input"
                      placeholder="e.g. Direct express"
                      value={routeForm.notes}
                      onChange={e => setRouteForm(f => ({ ...f, notes: e.target.value }))}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary w-full mt-16" style={{ padding: 14 }}>
                  ✓ Create Route
                </button>
              </form>
            </div>
          )}

          {/* Routes Cards */}
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading routes...</div>
          ) : journeys.length === 0 ? (
            <div className="glass-card">
              <div className="empty-state">
                <div className="empty-icon">📍</div>
                <h3>No Routes Created Today</h3>
                <p className="text-muted">Click "Add New Route" above to create the first route for today.</p>
                <button className="btn btn-primary mt-16" onClick={() => setShowNewRouteForm(true)}>
                  ＋ Add New Route
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-16">
              {journeys.map((j) => (
                <div
                  key={j.id}
                  className="glass-card"
                  style={{ cursor: 'pointer', transition: 'all 0.2s', borderLeft: '4px solid var(--accent)' }}
                  onClick={() => handleSelectRoute(j)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                        <span style={{ fontWeight: 900, fontSize: 18 }}>{j.origin}</span>
                        <span style={{ color: 'var(--accent)', fontSize: 20 }}>→</span>
                        <span style={{ fontWeight: 900, fontSize: 18 }}>{j.destination}</span>
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                        🕐 Departs {fmtTime(j.departureTime)}
                        {j.estimatedArrival && ` · Est. Arrival ${fmtTime(j.estimatedArrival)}`}
                        {j.fare && ` · GHS ${j.fare}`}
                      </div>
                      {j.notes && (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4, fontStyle: 'italic' }}>
                          📌 {j.notes}
                        </div>
                      )}
                    </div>
                    <span className={`badge ${j.status === 'active' ? 'badge-success' : 'badge-neutral'}`}>
                      {j.status.toUpperCase()}
                    </span>
                  </div>

                  {/* Route Stats */}
                  <div style={{
                    marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border-glass)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                  }}>
                    <div style={{ display: 'flex', gap: 16, fontSize: 13 }}>
                      <span>🚐 <strong>{j.busCount ?? 0}</strong> bus{(j.busCount ?? 0) !== 1 ? 'es' : ''}</span>
                      <span>🎫 <strong>{j.bookingCount ?? 0}</strong> passenger{(j.bookingCount ?? 0) !== 1 ? 's' : ''}</span>
                    </div>
                    <span style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 14 }}>
                      Manage Route & Buses →
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* LEVEL 2: ROUTE DETAIL & BUSES MANAGEMENT                 */}
      {/* ========================================================= */}
      {viewLevel === 'route-detail' && selectedJourney && (
        <div>
          {/* Back Button */}
          <button className="btn btn-ghost mb-16" onClick={() => setViewLevel('routes')}>
            ← Back to All Routes
          </button>

          {/* Route Overview Banner */}
          <div className="glass-card mb-20" style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-glass-strong)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span className="badge badge-neutral mb-8">Selected Route</span>
                <h2 style={{ fontSize: 22, fontWeight: 900 }}>
                  {selectedJourney.origin} → {selectedJourney.destination}
                </h2>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                  🕐 {fmtTime(selectedJourney.departureTime)}
                  {selectedJourney.estimatedArrival && ` · Arrives ~${fmtTime(selectedJourney.estimatedArrival)}`}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--accent)' }}>
                  {routeHeadCount.boarded}<span style={{ fontSize: 16, color: 'var(--text-muted)', fontWeight: 400 }}>/{routeHeadCount.total}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>boarded total</div>
              </div>
            </div>

            {/* Departure Action */}
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border-glass)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {(selectedJourney as any).departedAt ? (
                <div style={{
                  background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.4)',
                  borderRadius: 10, padding: '8px 16px', fontSize: 13, fontWeight: 700, color: '#16a34a',
                  display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  ✈️ Departed at {new Date((selectedJourney as any).departedAt).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' })}
                </div>
              ) : (
                <button
                  className="btn btn-primary"
                  onClick={handleMarkDeparted}
                  style={{ background: 'linear-gradient(135deg,#16a34a,#15803d)', fontSize: 13 }}
                >
                  ✈️ Mark as Departed
                </button>
              )}
              <button
                className="btn btn-secondary"
                onClick={() => fetchRouteDetail(selectedJourney.id)}
                style={{ fontSize: 13 }}
              >
                🔄 Refresh
              </button>
            </div>
          </div>

          {/* Buses Header & Add Bus Button */}
          <div className="flex justify-between items-center mb-20">
            <h3 style={{ fontSize: 18, fontWeight: 800 }}>Buses on this Route ({routeBuses.length})</h3>
            <button className="btn btn-primary" onClick={() => setShowAddBusForm(!showAddBusForm)}>
              {showAddBusForm ? '✕ Close Form' : '＋ Add Bus to Route'}
            </button>
          </div>

          {/* Add Bus Form */}
          {showAddBusForm && (
            <div className="glass-card mb-24" style={{ border: '1px solid var(--accent)' }}>
              <h3 style={{ marginBottom: 16 }}>🚐 Add Bus to {selectedJourney.origin} → {selectedJourney.destination}</h3>
              <form onSubmit={handleAddBus}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="form-group">
                    <label className="form-label">Car / Plate Number *</label>
                    <input
                      className="form-input"
                      placeholder="e.g. GR-1234-22"
                      value={busForm.carNumber}
                      onChange={e => setBusForm(f => ({ ...f, carNumber: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Car Type</label>
                    <select
                      className="form-select"
                      value={busForm.carType}
                      onChange={e => setBusForm(f => ({ ...f, carType: e.target.value }))}
                    >
                      {CAR_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Driver Name</label>
                    <input
                      className="form-input"
                      placeholder="e.g. Kwame Asante"
                      value={busForm.driver}
                      onChange={e => setBusForm(f => ({ ...f, driver: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Total Seats</label>
                    <input
                      className="form-input"
                      type="number"
                      placeholder="18"
                      value={busForm.totalSeats}
                      onChange={e => setBusForm(f => ({ ...f, totalSeats: e.target.value }))}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary w-full mt-16" style={{ padding: 14 }}>
                  ✓ Add Bus to Queue
                </button>
              </form>
            </div>
          )}

          {/* Buses List */}
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading buses...</div>
          ) : routeBuses.length === 0 ? (
            <div className="glass-card">
              <div className="empty-state">
                <div className="empty-icon">🚐</div>
                <h3>No Buses Added to this Route Yet</h3>
                <p className="text-muted">Click "Add Bus to Route" to enter available buses, seats, and driver details.</p>
                <button className="btn btn-primary mt-16" onClick={() => setShowAddBusForm(true)}>
                  ＋ Add Bus to Route
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-16">
              {routeBuses.map((b, idx) => {
                const filledSeats = b.totalSeats - b.seatsLeft;
                const fillPct = Math.round((filledSeats / b.totalSeats) * 100);
                const isActive = b.status === 'ACTIVE';

                return (
                  <div
                    key={b.id}
                    className="glass-card"
                    style={{ borderLeft: isActive ? '4px solid #4ade80' : '4px solid var(--border-glass)' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span style={{ fontWeight: 900, fontSize: 18 }}>{b.name || `${b.carType} (${b.carNumber})`}</span>
                          <span className={`badge ${isActive ? 'badge-success' : b.status === 'QUEUED' ? 'badge-warning' : 'badge-neutral'}`}>
                            {isActive ? '● ACTIVE' : b.status}
                          </span>
                        </div>
                        <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                          Plate: <strong>{b.carNumber || 'N/A'}</strong> · Driver: <strong>{b.driver || 'Unassigned'}</strong>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 16, fontWeight: 800 }}>{b.seatsLeft}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>seats left</div>
                      </div>
                    </div>

                    {/* Progress Fill */}
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4, color: 'var(--text-muted)' }}>
                        <span>Seats Capacity</span>
                        <span>{filledSeats} / {b.totalSeats} booked ({fillPct}%)</span>
                      </div>
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${fillPct}%` }} />
                      </div>
                    </div>

                    {/* Actions */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 12, borderTop: '1px solid var(--border-glass)' }}>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleSelectBus(b)}
                        >
                          📋 Manifest & Boarding →
                        </button>
                        {isActive && idx < routeBuses.length - 1 && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={handleActivateNextBus}
                          >
                            ⚡ Activate Next
                          </button>
                        )}
                      </div>

                      {/* Queue Reordering & Deletion */}
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {idx > 0 && (
                          <button
                            className="btn btn-ghost btn-sm"
                            title="Move Earlier in Queue"
                            onClick={() => handleReorderBus(b.id, 'up')}
                          >
                            ▲
                          </button>
                        )}
                        {idx < routeBuses.length - 1 && (
                          <button
                            className="btn btn-ghost btn-sm"
                            title="Move Later in Queue"
                            onClick={() => handleReorderBus(b.id, 'down')}
                          >
                            ▼
                          </button>
                        )}
                        <button
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--danger)' }}
                          title="Remove Bus from Route"
                          onClick={() => handleDeleteBus(b.id)}
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* LEVEL 3: BUS MANIFEST & BOARDING APPROVAL                */}
      {/* ========================================================= */}
      {viewLevel === 'bus-manifest' && selectedBus && (
        <div>
          {/* Back Button */}
          <button className="btn btn-ghost mb-16" onClick={() => setViewLevel('route-detail')}>
            ← Back to Route ({selectedJourney?.origin} → {selectedJourney?.destination})
          </button>

          {/* Bus Summary Banner */}
          <div className="glass-card mb-20" style={{ background: 'var(--bg-tertiary)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span className="badge badge-success mb-8">
                  {selectedBus.status === 'ACTIVE' ? '● ACTIVE BUS' : selectedBus.status}
                </span>
                <h2 style={{ fontSize: 20, fontWeight: 900 }}>{selectedBus.name}</h2>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                  Driver: <strong>{selectedBus.driver || 'TBD'}</strong> · Plate: <strong>{selectedBus.carNumber || 'N/A'}</strong>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--accent)' }}>
                  {busHeadCount.boarded}<span style={{ fontSize: 16, color: 'var(--text-muted)', fontWeight: 400 }}>/{busHeadCount.total}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>boarded</div>
              </div>
            </div>
          </div>

          {/* Search bar */}
          <div className="form-group mb-16">
            <input
              className="form-input"
              placeholder="🔍 Search passenger by phone or seat number..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {/* Passenger List */}
          {loading ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading passengers...</div>
          ) : filteredBusBookings.length === 0 ? (
            <div className="glass-card">
              <div className="empty-state">
                <div className="empty-icon">📋</div>
                <h3>No Booked Passengers</h3>
                <p className="text-muted">{search ? 'No passengers match your search.' : 'No passengers have booked this bus yet.'}</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-12">
              {filteredBusBookings.map((b) => (
                <div key={b.id} className="glass-card" style={{ padding: '14px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{
                        width: 44, height: 44, borderRadius: '50%',
                        background: b.status === 'boarded' ? 'linear-gradient(135deg, #4ade80, #16a34a)' : 'var(--accent-soft)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 900, fontSize: 15, color: b.status === 'boarded' ? '#000' : 'var(--accent)'
                      }}>
                        {b.status === 'boarded' ? '✓' : (b.seatNumber || '?')}
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: 16 }}>{b.phone}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          {b.seatNumber ? `Seat #${b.seatNumber}` : 'Seat assigned upon boarding'} · Booked at {fmtTime(b.createdAt)}
                        </div>
                      </div>
                    </div>

                    <div>
                      {b.status === 'boarded' ? (
                        <span className="badge badge-success">✓ Boarded</span>
                      ) : (
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleConfirmBoarding(b.id, b.phone)}
                        >
                          Approve Boarding
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Standby Passengers section (Passengers from queued buses ready to join current bus) */}
          {selectedBus.status === 'ACTIVE' && standbyBookings.length > 0 && (
            <div className="glass-card mt-24" style={{ border: '1px solid var(--accent)' }}>
              <div className="glass-card-header mb-16">
                <div>
                  <h3 style={{ fontSize: 16 }}>👥 Standby Queue ({standbyBookings.length})</h3>
                  <p className="text-sm text-muted">Passengers booked for upcoming queued buses who are at the station and ready to join this bus.</p>
                </div>
                <span className="badge badge-warning">{selectedBus.seatsLeft} seats open</span>
              </div>

              <div className="flex flex-col gap-12">
                {standbyBookings.map((sb) => (
                  <div key={sb.id} className="passenger-row flex justify-between items-center" style={{ padding: '12px 16px', background: 'var(--bg-tertiary)' }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 15 }}>{sb.phone}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Booked at {fmtTime(sb.createdAt)} · Currently queued for Bus #{sb.busId}
                      </div>
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => handleStandbyBoard(sb.id)}
                      disabled={selectedBus.seatsLeft <= 0}
                    >
                      {selectedBus.seatsLeft <= 0 ? 'Bus Full' : '＋ Board Standby'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Activate Next Bus CTA if active */}
          {selectedBus.status === 'ACTIVE' && (
            <div className="mt-24">
              <button
                className="btn btn-secondary w-full"
                style={{ padding: 16, fontSize: 15, fontWeight: 700 }}
                onClick={handleActivateNextBus}
              >
                ⚡ Full / Departing — Activate Next Bus in Queue
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
