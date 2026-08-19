import { useEffect, useRef, useState } from 'react';
import { requestJson } from '../lib/api';
import type { AuthSession } from '../lib/auth';
import { BookingTicket } from '../components/BookingTicket';
import { SeatMap } from '../components/SeatMap';
import { TicketModal } from '../components/TicketModal';

const PAYSTACK_PUBLIC_KEY = 'pk_test_b33eb9f01bcc03073221301c86d2127e87f9fed1';

type PassengerHomeProps = {
  session: AuthSession;
  mode?: 'home' | 'bookings';
};

export function PassengerHome({ session, mode = 'home' }: PassengerHomeProps) {
  const [busState, setBusState] = useState<any>(null);
  const [bookings, setBookings] = useState<any[]>([]);
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<any | null>(null);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [fare, setFare] = useState<number>(70);
  const [journeys, setJourneys] = useState<any[]>([]);
  const [globalFare, setGlobalFare] = useState<number>(70);
  const [selectedJourney, setSelectedJourney] = useState<any | null>(null);
  const [smsNotification, setSmsNotification] = useState<string | null>(null);
  const [activeCityFilter, setActiveCityFilter] = useState<string>('All');
  const [journeySearch, setJourneySearch] = useState<string>('');
  const [bookingFilterTab, setBookingFilterTab] = useState<'current' | 'past'>('current');
  const [journeysLoading, setJourneysLoading] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetchData();
    intervalRef.current = setInterval(fetchData, 15000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [selectedJourney]);

  const fetchData = async () => {
    try {
      const busStateUrl = selectedJourney ? `/bus-state?journeyId=${selectedJourney.id}` : '/bus-state';
      const [busRes, bookingsRes, journeysRes] = await Promise.all([
        requestJson<any>(busStateUrl),
        requestJson<any>('/my/bookings'),
        requestJson<any>('/journeys').catch(() => ({ journeys: [], globalFare: 70 }))
      ]);
      if (busRes.activeBus !== undefined) {
        setBusState(busRes);
        if (busRes.fare) setFare(busRes.fare);
      }
      if (bookingsRes.bookings) setBookings(bookingsRes.bookings);
      if (journeysRes.journeys) setJourneys(journeysRes.journeys);
      if (journeysRes.globalFare) {
        setGlobalFare(journeysRes.globalFare);
        setFare(journeysRes.globalFare);
      }
      setJourneysLoading(false);
    } catch (err: any) {
      // silent on background refresh
    } finally {
      setLoading(false);
    }
  };

  const [cancelModalBooking, setCancelModalBooking] = useState<any | null>(null);
  const [rebookModalBooking, setRebookModalBooking] = useState<any | null>(null);
  const [rebookJourneyId, setRebookJourneyId] = useState<string>('');

  // Guest booking state
  const [isGuestBooking, setIsGuestBooking] = useState(false);
  const [guestName, setGuestName]   = useState('');
  const [guestPhone, setGuestPhone] = useState('');

  const openPaystack = () => {
    setError('');
    if (!selectedSeat) {
      setError('Please select a seat on the map before proceeding to payment.');
      return;
    }
    setPaymentLoading(true);

    const PaystackPop = (window as any).PaystackPop;
    if (!PaystackPop) {
      handleBookWithRef(null);
      return;
    }

    const handler = PaystackPop.setup({
      key: PAYSTACK_PUBLIC_KEY,
      email: `${session.phone}@skipq.app`,
      amount: fare * 100,
      currency: 'GHS',
      ref: `skipq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      metadata: { phone: session.phone, seatNumber: selectedSeat },
      onClose: () => {
        setPaymentLoading(false);
        setError('Payment was cancelled.');
      },
      callback: (response: { reference: string }) => {
        handleBookWithRef(response.reference);
      },
    });

    handler.openIframe();
  };

  const handleBookWithRef = async (paystackRef: string | null) => {
    setError('');
    setSuccess('');
    if (!selectedSeat) {
      setError('Please select a seat on the map before booking.');
      setPaymentLoading(false);
      return;
    }
    if (isGuestBooking && !guestName.trim()) {
      setError('Please enter the guest\'s full name.');
      setPaymentLoading(false);
      return;
    }
    if (isGuestBooking && !guestPhone.trim()) {
      setError('Please enter the guest\'s phone number.');
      setPaymentLoading(false);
      return;
    }
    try {
      const body: any = {
        journeyId: selectedJourney?.id ?? null,
        seatNumber: selectedSeat,
        isGuestBooking,
        guestName:  isGuestBooking ? guestName.trim()  : undefined,
        guestPhone: isGuestBooking ? guestPhone.trim() : undefined,
      };
      if (paystackRef) body.paystackRef = paystackRef;

      const res = await requestJson<any>('/bookings', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      if (res.error) throw new Error(res.error);

      const successMsg = isGuestBooking
        ? `Guest seat #${selectedSeat} booked for ${guestName}!`
        : `Seat #${selectedSeat} booked successfully!`;
      setSuccess(successMsg);
      setSelectedSeat(null);
      setIsGuestBooking(false); setGuestName(''); setGuestPhone('');
      await fetchData();
      const latest = await requestJson<any>('/my/bookings');
      if (latest.bookings?.length > 0) {
        const newBooking = latest.bookings[0];
        const shortRef = newBooking.id.slice(-8).toUpperCase();
        setConfirmedBooking({
          ...newBooking,
          busName: busState?.activeBus?.name,
          journeyRoute: selectedJourney ? `${selectedJourney.origin} → ${selectedJourney.destination}` : 'Koforidua → Accra',
        });
        const smsTarget = isGuestBooking ? guestPhone.trim() : session?.phone;
        setSmsNotification(`📱 SMS sent to ${smsTarget}: "SkipQ Booking Confirmed${isGuestBooking ? ` for ${guestName}` : ''}! Seat #${newBooking.seatNumber || 'TBA'} — Ref: #${shortRef}"`);
        setTimeout(() => setSmsNotification(null), 12000);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to book seat');
    } finally {
      setPaymentLoading(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelModalBooking) return;
    try {
      const res = await requestJson<any>(`/my/bookings/${cancelModalBooking.id}`, { method: 'DELETE' });
      setSuccess(res.message || 'Booking cancelled.');
      setCancelModalBooking(null);
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to cancel booking');
    }
  };

  const handleRebook = async () => {
    if (!rebookModalBooking || !rebookJourneyId) return;
    try {
      const res = await requestJson<any>(`/my/bookings/${rebookModalBooking.id}/rebook`, {
        method: 'POST',
        body: JSON.stringify({ journeyId: rebookJourneyId }),
      });
      setSuccess(res.message || 'Rebooked successfully for free!');
      setRebookModalBooking(null);
      fetchData();
    } catch (err: any) {
      setError(err.message || 'Failed to rebook');
    }
  };

  const handleSubmitTicket = async (subject: string, message: string) => {
    await requestJson('/support/tickets', {
      method: 'POST',
      body: JSON.stringify({ subject, message })
    });
    setSuccess('Support ticket submitted.');
    setTicketModalOpen(false);
  };

  if (loading) return <div style={{ padding: 48, textAlign: 'center' }}>Loading portal data...</div>;

  const formatTime = (dt: string) => new Date(dt).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' });
  const formatDuration = (dep: string, arr: string | null) => {
    if (!arr) return null;
    const mins = Math.round((new Date(arr).getTime() - new Date(dep).getTime()) / 60000);
    if (mins < 60) return `~${mins}m`;
    return `~${Math.floor(mins / 60)}h ${mins % 60}m`;
  };

  const filteredJourneys = journeys.filter(j => {
    const matchesSearch = !journeySearch ||
      j.origin.toLowerCase().includes(journeySearch.toLowerCase()) ||
      j.destination.toLowerCase().includes(journeySearch.toLowerCase());
    const matchesCity = activeCityFilter === 'All' ||
      j.origin.toLowerCase().includes(activeCityFilter.toLowerCase()) ||
      j.destination.toLowerCase().includes(activeCityFilter.toLowerCase());
    return matchesSearch && matchesCity;
  });

  const fillPercentage = busState?.activeBus
    ? ((busState.activeBus.totalSeats - busState.activeBus.seatsLeft) / busState.activeBus.totalSeats) * 100
    : 0;

  // Split bookings into current/upcoming vs past/previous
  const currentBookings = bookings.filter(b => b.status === 'confirmed' || b.status === 'boarded');
  const pastBookings = bookings.filter(b => b.status !== 'confirmed' && b.status !== 'boarded');

  return (
    <div className="fade-in">
      {smsNotification && (
        <div className="alert alert-warning mb-20" style={{ background: 'linear-gradient(135deg, rgba(245,158,11,0.25), rgba(245,158,11,0.08))', border: '1px solid var(--accent)', color: '#fff', fontSize: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
            <span>{smsNotification}</span>
            <button className="btn btn-ghost btn-sm" style={{ padding: '2px 8px', color: '#fff' }} onClick={() => setSmsNotification(null)}>✕</button>
          </div>
        </div>
      )}

      {error && <div className="alert alert-danger mb-16">⚠️ {error}</div>}
      {success && <div className="alert alert-success mb-16">✅ {success}</div>}

      {/* ========================================================= */}
      {/* MODE 1: BOOKINGS TAB PAGE (/bookings)                      */}
      {/* ========================================================= */}
      {mode === 'bookings' ? (
        <div>
          <div className="page-header flex justify-between items-center mb-24">
            <div>
              <div className="page-eyebrow">My Tickets & Travel Ledger</div>
              <h1>🎫 My Bookings</h1>
              <p className="text-secondary">View active QR boarding passes, manage reservations, and access trip history.</p>
            </div>
            <button className="btn btn-secondary" onClick={() => setTicketModalOpen(true)}>💬 Support</button>
          </div>

          {/* Sub-tab Navigation */}
          <div className="tab-bar mb-24">
            <button
              className={`tab ${bookingFilterTab === 'current' ? 'active' : ''}`}
              onClick={() => setBookingFilterTab('current')}
            >
              🟢 Current & Upcoming ({currentBookings.length})
            </button>
            <button
              className={`tab ${bookingFilterTab === 'past' ? 'active' : ''}`}
              onClick={() => setBookingFilterTab('past')}
            >
              📜 Past & Previous History ({pastBookings.length})
            </button>
          </div>

          {/* Current Bookings */}
          {bookingFilterTab === 'current' && (
            <div className="glass-card">
              <div className="glass-card-header">
                <h2>🟢 Active & Confirmed Passes</h2>
                <span className="badge badge-success">{currentBookings.length} Active</span>
              </div>

              {currentBookings.length > 0 ? (
                <div className="flex flex-col gap-12">
                  {currentBookings.map((b: any) => (
                    <div key={b.id} className="passenger-row flex justify-between items-center" style={{ padding: '16px 20px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <span className="font-bold block" style={{ fontSize: 18, color: 'var(--accent)' }}>SEAT #{b.seatNumber || 'TBA'}</span>
                          <span className="badge badge-success">{b.status.toUpperCase()}</span>
                        </div>
                        <div className="text-sm text-secondary" style={{ marginTop: 4 }}>
                          📅 Booked: {new Date(b.createdAt).toLocaleString('en-GH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          Ref: #{b.id.slice(-8).toUpperCase()} · Bus #{b.busId}
                        </div>
                      </div>

                      <div className="flex gap-8 items-center">
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => setConfirmedBooking({ ...b, busName: `Bus #${b.busId}` })}
                        >
                          🎫 QR Pass
                        </button>
                        <button
                          className="btn-cancel-sm"
                          onClick={() => setCancelModalBooking(b)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state" style={{ padding: '40px 20px' }}>
                  <div className="empty-icon">🎫</div>
                  <h3>No Active Bookings</h3>
                  <p className="text-sm text-muted">You do not have any active bus reservations. Select a trip on the Home page to book a seat.</p>
                </div>
              )}
            </div>
          )}

          {/* Past Bookings */}
          {bookingFilterTab === 'past' && (
            <div className="glass-card">
              <div className="glass-card-header">
                <h2>📜 Travel History & Missed Trips</h2>
                <span className="badge badge-neutral">{pastBookings.length} Records</span>
              </div>

              {pastBookings.length > 0 ? (
                <div className="flex flex-col gap-12">
                  {pastBookings.map((b: any) => {
                    const isMissed = b.status === 'missed_bus';
                    const isCancelled = b.status === 'cancelled';
                    return (
                      <div key={b.id} className="passenger-row flex justify-between items-center" style={{ padding: '16px 20px', borderLeft: isMissed ? '4px solid #ef4444' : undefined }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="font-bold block" style={{ fontSize: 16 }}>Seat #{b.seatNumber || 'TBA'}</span>
                            {isMissed && <span className="badge badge-danger">⚠️ MISSED TRIP</span>}
                            {isCancelled && <span className="badge badge-warning">CANCELLED</span>}
                            {b.status === 'completed' && <span className="badge badge-info">COMPLETED</span>}
                          </div>
                          <span className="text-sm text-muted">
                            Date: {new Date(b.createdAt).toLocaleString('en-GH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          {b.notes && <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 2 }}>{b.notes}</div>}
                        </div>

                        <div className="flex gap-8 items-center">
                          {isMissed && (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setRebookModalBooking(b);
                                if (journeys.length > 0) setRebookJourneyId(journeys[0].id);
                              }}
                            >
                              🔄 Rebook Free
                            </button>
                          )}
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => setConfirmedBooking({ ...b, busName: `Bus #${b.busId}` })}
                          >
                            📄 View Details
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="empty-state" style={{ padding: '40px 20px' }}>
                  <div className="empty-icon">📜</div>
                  <h3>No Past History</h3>
                  <p className="text-sm text-muted">Your past completed, missed, or cancelled trips will appear here.</p>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (

        /* ========================================================= */
        /* MODE 2: HOME PAGE (/): BOOK A SEAT & TRIP SELECTION       */
        /* ========================================================= */
        <div>
          {!selectedJourney ? (
            <div>
              <div className="page-header mb-24 flex justify-between items-center">
                <div>
                  <div className="page-eyebrow">Travel Today</div>
                  <h1>Where are you going?</h1>
                  <p className="text-secondary">Select your journey to view available buses and book a seat.</p>
                </div>
                <button className="btn btn-secondary" onClick={() => setTicketModalOpen(true)}>💬 Support</button>
              </div>

              {/* City Destination Quick Filter Pills */}
              <div className="flex gap-8 mb-16" style={{ flexWrap: 'wrap' }}>
                {['All', 'Accra', 'Kumasi', 'Koforidua', 'Takoradi', 'Ho', 'Cape Coast'].map(city => (
                  <button
                    key={city}
                    className={`badge ${activeCityFilter === city ? 'badge-warning' : 'badge-neutral'}`}
                    style={{ cursor: 'pointer', padding: '6px 14px', fontSize: 13 }}
                    onClick={() => setActiveCityFilter(city)}
                  >
                    {city === 'All' ? '🌐 All Cities' : `📍 ${city}`}
                  </button>
                ))}
              </div>

              {/* Search */}
              <div className="form-group mb-20">
                <input
                  className="form-input"
                  placeholder="🔍 Search destination or origin..."
                  value={journeySearch}
                  onChange={e => setJourneySearch(e.target.value)}
                />
              </div>

              {/* Journey list */}
              {journeysLoading ? (
                <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>Loading available trips...</div>
              ) : filteredJourneys.length === 0 ? (
                <div className="glass-card">
                  <div className="empty-state">
                    <div className="empty-icon">🗺️</div>
                    <h3>No Trips Available</h3>
                    <p className="text-sm text-muted">
                      {journeySearch ? 'No journeys match your search.' : 'No trips have been scheduled for today yet. Check back soon.'}
                    </p>
                    {journeySearch && (
                      <button className="btn btn-ghost mt-16" onClick={() => setJourneySearch('')}>Clear search</button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-16">
                  {filteredJourneys.map(j => {
                    const duration = formatDuration(j.departureTime, j.estimatedArrival);
                    const journeyFare = j.fare ?? globalFare;
                    return (
                      <div
                        key={j.id}
                        className="journey-card"
                        onClick={() => { setSelectedJourney(j); setFare(journeyFare); }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                              <span style={{ fontWeight: 800, fontSize: 18, color: 'var(--text-primary)' }}>{j.origin}</span>
                              <span style={{
                                background: 'var(--red-50)', border: '1px solid var(--red-200)',
                                borderRadius: 'var(--radius-full)', padding: '2px 10px',
                                color: 'var(--accent)', fontSize: 13, fontWeight: 900, flexShrink: 0,
                              }}>→</span>
                              <span style={{ fontWeight: 800, fontSize: 18, color: 'var(--text-primary)' }}>{j.destination}</span>
                            </div>
                            <div style={{ fontSize: 13, color: 'var(--text-muted)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                              <span>🕐 {formatTime(j.departureTime)}</span>
                              {duration && <span>⏱ {duration}</span>}
                              {j.estimatedArrival && <span>🏁 ~{formatTime(j.estimatedArrival)}</span>}
                            </div>
                          </div>
                          <div style={{ textAlign: 'right', flexShrink: 0, marginLeft: 16 }}>
                            <div style={{ fontWeight: 900, fontSize: 22, color: 'var(--red-700)', lineHeight: 1 }}>GHS {journeyFare}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>per seat</div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', gap: 8 }}>
                            <span style={{ fontSize: 12, padding: '4px 10px', background: 'var(--bg-tertiary)', borderRadius: 20, color: 'var(--text-secondary)', border: '1px solid var(--border-glass)' }}>
                              👥 {j.bookedCount ?? 0} booked
                            </span>
                            <span style={{
                              fontSize: 12, padding: '4px 10px', borderRadius: 20, fontWeight: 700,
                              background: j.status === 'active' ? 'rgba(21,128,61,0.10)' : 'var(--accent-soft)',
                              color: j.status === 'active' ? 'var(--success)' : 'var(--accent)',
                              border: `1px solid ${j.status === 'active' ? 'rgba(21,128,61,0.2)' : 'var(--red-200)'}`,
                            }}>
                              {j.status === 'active' ? '● Live' : '○ Scheduled'}
                            </span>
                          </div>
                          <span style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 13 }}>Book now →</span>
                        </div>

                        {j.notes && (
                          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 12, fontStyle: 'italic', borderTop: '1px solid var(--border-glass)', paddingTop: 10 }}>
                            📌 {j.notes}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div>
              {/* Selected journey banner */}
              <div className="glass-card mb-20" style={{ padding: '12px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Selected Trip</div>
                    <div style={{ fontWeight: 800, fontSize: 16, marginTop: 2 }}>
                      {selectedJourney.origin} → {selectedJourney.destination}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      🕐 {formatTime(selectedJourney.departureTime)}
                    </div>
                  </div>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSelectedJourney(null)}
                  >
                    ← Change
                  </button>
                </div>
              </div>

              <div className="page-header flex justify-between items-center mb-24">
                <div>
                  <div className="page-eyebrow">Passenger Portal</div>
                  <h1>Hello, {session?.name || session?.phone || 'Passenger'}</h1>
                  <p className="text-secondary">{selectedJourney.origin} → {selectedJourney.destination} Route</p>
                </div>
                <button className="btn btn-secondary" onClick={() => setTicketModalOpen(true)}>💬 Support</button>
              </div>

              <div className="dashboard-grid mb-24">
                {/* Left: Bus + Seat Map */}
                <div className="glass-card">
                  <div className="glass-card-header">
                    <h2>🚐 Active Bus</h2>
                    <button className="btn btn-ghost btn-sm" onClick={fetchData}>↻ Refresh</button>
                  </div>
                  {busState?.activeBus ? (
                    <>
                      <div className="flex justify-between items-center mb-8">
                        <span style={{ fontWeight: 700, fontSize: 16 }}>{busState.activeBus.name}</span>
                        <span className="badge badge-info">{busState.activeBus.seatsLeft} seats left</span>
                      </div>
                      <p className="text-sm text-muted mb-16">Driver: {busState.activeBus.driver || 'TBA'}</p>

                      <div className="progress-bar mb-8">
                        <div className="progress-fill" style={{ width: `${fillPercentage}%` }} />
                      </div>
                      <p className="text-sm text-muted mb-20">
                        {busState.activeBus.totalSeats - busState.activeBus.seatsLeft} / {busState.activeBus.totalSeats} seats booked
                      </p>

                      <SeatMap
                        totalSeats={busState.activeBus.totalSeats}
                        bookedCount={busState.activeBus.totalSeats - busState.activeBus.seatsLeft}
                        selectedSeat={selectedSeat}
                        onSelectSeat={setSelectedSeat}
                      />

                      <div className="mt-20" style={{ background: 'var(--accent-soft)', border: '1px solid rgba(245,158,11,0.2)', borderRadius: 12, padding: '12px 16px', marginBottom: 16 }}>
                        <div className="flex justify-between items-center">
                          <span className="text-sm">Fare per seat</span>
                          <span style={{ fontWeight: 800, fontSize: 18, color: 'var(--accent)' }}>GHS {fare}</span>
                        </div>
                        <p className="text-sm text-muted mt-8" style={{ marginTop: 4 }}>Secure payment powered by Paystack</p>
                      </div>

                      {/* ── Guest Booking Toggle ── */}
                      <div style={{
                        background: 'var(--red-50)', border: '1px solid var(--red-200)',
                        borderRadius: 12, padding: '12px 16px', marginBottom: 14,
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>👥 Book for a Guest</div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                              You pay, ticket is issued in guest's name
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => { setIsGuestBooking(g => !g); setGuestName(''); setGuestPhone(''); }}
                            style={{
                              width: 44, height: 24, borderRadius: 12, border: 'none', cursor: 'pointer',
                              background: isGuestBooking ? 'var(--red-600)' : 'var(--red-200)',
                              transition: 'background 0.2s', position: 'relative', flexShrink: 0,
                            }}
                          >
                            <span style={{
                              position: 'absolute', top: 2, left: isGuestBooking ? 22 : 2,
                              width: 20, height: 20, borderRadius: '50%', background: '#fff',
                              transition: 'left 0.2s', boxShadow: '0 1px 4px rgba(0,0,0,0.2)',
                            }} />
                          </button>
                        </div>

                        {isGuestBooking && (
                          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label">Guest Full Name *</label>
                              <input
                                className="form-input"
                                placeholder="e.g. Kwame Mensah"
                                value={guestName}
                                onChange={e => setGuestName(e.target.value)}
                              />
                            </div>
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label">Guest Phone Number *</label>
                              <input
                                className="form-input"
                                type="tel"
                                placeholder="e.g. 0241234567"
                                value={guestPhone}
                                onChange={e => setGuestPhone(e.target.value)}
                              />
                              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                                SMS confirmation will be sent to this number
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        className="btn btn-primary w-full"
                        onClick={openPaystack}
                        disabled={paymentLoading || !selectedSeat || busState.activeBus.seatsLeft === 0}
                      >
                        {paymentLoading
                          ? '⏳ Processing...'
                          : busState.activeBus.seatsLeft === 0
                            ? 'Sold Out'
                            : !selectedSeat
                              ? '👆 Please Select a Seat Above'
                              : isGuestBooking
                                ? `💳 Pay GHS ${fare} & Book Seat #${selectedSeat} for Guest`
                                : `💳 Pay GHS ${fare} & Book Seat #${selectedSeat}`}
                      </button>

                      {import.meta.env.DEV && (
                        <button
                          className="btn btn-secondary w-full mt-8"
                          onClick={() => {
                            if (!selectedSeat) {
                              setError('Please select a seat on the seat map first.');
                              return;
                            }
                            setPaymentLoading(true);
                            handleBookWithRef('DEMO_DEV_BYPASS');
                          }}
                          disabled={paymentLoading || !selectedSeat || busState.activeBus.seatsLeft === 0}
                          style={{ fontSize: 13, padding: '10px 0', opacity: 0.7 }}
                        >
                          {!selectedSeat
                            ? 'Select Seat to Fast Book'
                            : `⚡ Dev: Fast Book Seat #${selectedSeat}`}
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="empty-state">
                      <div className="empty-icon">🚐</div>
                      <h3>No Active Bus</h3>
                      <p className="text-sm text-muted">No bus is currently available for this trip. Please check back soon.</p>
                    </div>
                  )}
                </div>

                {/* Right: Station Info */}
                <div className="flex flex-col gap-20">
                  <div className="glass-card">
                    <h3 style={{ marginBottom: 12 }}>📢 Station Notice</h3>
                    {busState?.agentNote ? (
                      <p className="text-sm">{busState.agentNote}</p>
                    ) : (
                      <p className="text-sm text-muted">No updates at this time. Please proceed to board when your seat is assigned.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cancellation Policy Modal */}
      {cancelModalBooking && (() => {
        const hoursElapsed = (Date.now() - new Date(cancelModalBooking.createdAt).getTime()) / (1000 * 60 * 60);
        const isOver4Hours = hoursElapsed > 4;
        const actualFare = cancelModalBooking.fare ?? fare;
        const penaltyAmount = isOver4Hours ? Math.round(actualFare * 0.25 * 100) / 100 : 0;
        const refundAmount = actualFare - penaltyAmount;

        return (
          <div className="modal-overlay" onClick={() => setCancelModalBooking(null)}>
            <div className="modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
              <div className="modal-header">
                <h2>⚠️ Cancel Booking</h2>
                <button className="modal-close" onClick={() => setCancelModalBooking(null)}>✕</button>
              </div>

              <p className="text-sm text-muted mb-16">
                Review your refund calculation below based on SkipQ cancellation policy.
              </p>

              <div style={{ background: 'var(--bg-tertiary)', borderRadius: 12, padding: 16, display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
                <div className="flex justify-between text-sm">
                  <span>Booking Ref:</span>
                  <strong style={{ fontFamily: 'monospace' }}>#{cancelModalBooking.id.slice(-8).toUpperCase()}</strong>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Time Elapsed since Confirmation:</span>
                  <strong>{hoursElapsed.toFixed(1)} hours</strong>
                </div>
                <div className="flex justify-between text-sm">
                  <span>Original Fare Paid:</span>
                  <strong>GHS {actualFare.toFixed(2)}</strong>
                </div>
                <div className="flex justify-between text-sm" style={{ color: isOver4Hours ? 'var(--danger)' : '#4ade80' }}>
                  <span>Cancellation Fee ({isOver4Hours ? '25% Penalty' : 'Within 4h Grace Period'}):</span>
                  <strong>{isOver4Hours ? `- GHS ${penaltyAmount.toFixed(2)}` : 'GHS 0.00 (Full Refund)'}</strong>
                </div>
                <div className="flex justify-between text-sm" style={{ borderTop: '1px solid var(--border-glass)', paddingTop: 10, fontWeight: 800, fontSize: 16 }}>
                  <span>Net Refund Amount:</span>
                  <strong style={{ color: 'var(--accent)' }}>GHS {refundAmount.toFixed(2)}</strong>
                </div>
              </div>

              <div className="modal-actions">
                <button className="btn btn-ghost" onClick={() => setCancelModalBooking(null)}>Keep Reservation</button>
                <button className="btn btn-danger" onClick={confirmCancel}>Confirm Cancellation</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Free Rebook Modal for Missed Bus */}
      {rebookModalBooking && (
        <div className="modal-overlay" onClick={() => setRebookModalBooking(null)}>
          <div className="modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>🔄 Free Rebooking (Missed Bus)</h2>
              <button className="modal-close" onClick={() => setRebookModalBooking(null)}>✕</button>
            </div>

            <p className="text-sm text-muted mb-16">
              You missed your scheduled bus for Seat #{rebookModalBooking.seatNumber || 'TBA'}. Per SkipQ policy, you can transfer to another trip for free!
            </p>

            <div className="form-group mb-20">
              <label className="form-label">Select New Journey / Trip *</label>
              <select
                className="form-select"
                value={rebookJourneyId}
                onChange={e => setRebookJourneyId(e.target.value)}
              >
                {journeys.map(j => (
                  <option key={j.id} value={j.id}>
                    {j.origin} → {j.destination} ({new Date(j.departureTime).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' })})
                  </option>
                ))}
              </select>
            </div>

            <div className="modal-actions">
              <button className="btn btn-ghost" onClick={() => setRebookModalBooking(null)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleRebook}>Confirm Free Rebook</button>
            </div>
          </div>
        </div>
      )}

      {/* Support Ticket Modal */}
      {ticketModalOpen && (
        <TicketModal
          isOpen={ticketModalOpen}
          onClose={() => setTicketModalOpen(false)}
          onSubmit={handleSubmitTicket}
        />
      )}

      {/* Printable Boarding Pass Ticket Modal */}
      <BookingTicket
        booking={confirmedBooking}
        onClose={() => setConfirmedBooking(null)}
      />
    </div>
  );
}
