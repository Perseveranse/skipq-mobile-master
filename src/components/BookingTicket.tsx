import { useMemo } from 'react';

type Booking = {
  id: string;
  phone: string;
  busId: number;
  busName?: string;
  journeyRoute?: string;
  status: string;
  paymentStatus: string;
  seatNumber?: number;
  createdAt: string;
  isGuestBooking?: boolean;
  guestName?: string;
  guestPhone?: string;
};

type BookingTicketProps = {
  booking: Booking | null;
  onClose: () => void;
};

// Simple deterministic QR-style SVG
function QRCodeSVG({ value, size = 120 }: { value: string; size?: number }) {
  const cells = useMemo(() => {
    const grid = Array.from({ length: 21 }, () => Array(21).fill(false));
    const addFinder = (sr: number, sc: number) => {
      for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++)
        if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4))
          grid[sr + r][sc + c] = true;
    };
    addFinder(0, 0); addFinder(0, 14); addFinder(14, 0);
    let hash = 0;
    for (let i = 0; i < value.length; i++) { hash = (hash << 5) - hash + value.charCodeAt(i); hash |= 0; }
    for (let r = 0; r < 21; r++) for (let c = 0; c < 21; c++) {
      const inTL = r < 8 && c < 8, inTR = r < 8 && c >= 13, inBL = r >= 13 && c < 8;
      if (inTL || inTR || inBL) continue;
      const seed = (r * 21 + c * 31 + Math.abs(hash)) % 100;
      if (seed % 2 === 0 || (r + c) % 3 === 0) grid[r][c] = true;
    }
    return grid;
  }, [value]);
  const tile = size / 21;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}
      style={{ background: '#fff', padding: 6, borderRadius: 8, flexShrink: 0 }}>
      {cells.map((row, rIdx) => row.map((cell, cIdx) => cell ? (
        <rect key={`${rIdx}-${cIdx}`} x={cIdx * tile} y={rIdx * tile} width={tile} height={tile} fill="#1a1a2e" />
      ) : null))}
    </svg>
  );
}

export function BookingTicket({ booking, onClose }: BookingTicketProps) {
  if (!booking) return null;

  const isGuest = Boolean(booking.isGuestBooking && booking.guestName);
  const shortRef = booking.id.slice(-8).toUpperCase();
  const date = new Date(booking.createdAt).toLocaleDateString('en-GH', {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
  });
  const time = new Date(booking.createdAt).toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' });

  const handlePrint = () => {
    const printContent = document.getElementById('skipq-ticket-print');
    if (!printContent) return;
    const win = window.open('', '_blank', 'width=540,height=820');
    if (!win) return;
    win.document.write(`
      <html><head><title>SkipQ Boarding Pass</title>
      <style>
        body { font-family: system-ui, sans-serif; background: #fff; color: #000; padding: 24px; }
        .header { background: #dc2626; color: #fff; padding: 20px; border-radius: 12px; margin-bottom: 16px; }
        .seat { background: #fee2e2; border: 2px solid #dc2626; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 16px; }
        .seat-num { font-size: 40px; font-weight: 900; color: #dc2626; }
        .guest-badge { background: #fef3c7; border: 1px solid #f59e0b; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px; }
        .ref-row { display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid #eee; font-size: 14px; }
        .ref-code { font-family: monospace; font-size: 22px; font-weight: 900; letter-spacing: 3px; }
      </style></head><body>
      ${printContent.innerHTML}
      </body></html>
    `);
    win.document.close();
    win.print();
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <h2>🎫 Official Boarding Pass</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div id="skipq-ticket-print">

          {/* Header strip */}
          <div style={{
            background: 'linear-gradient(135deg, #dc2626, #991b1b)',
            borderRadius: 16, padding: '18px 22px', marginBottom: 14, color: '#fff',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', opacity: 0.8 }}>
                SkipQ Express Pass
              </span>
              <span style={{ background: 'rgba(0,0,0,0.3)', borderRadius: 20, padding: '3px 10px', fontSize: 11, fontWeight: 700 }}>
                {booking.status.toUpperCase()}
              </span>
            </div>
            <div style={{ fontSize: 21, fontWeight: 900, marginTop: 6 }}>
              {booking.journeyRoute || 'Koforidua → Accra'}
            </div>
            <div style={{ fontSize: 13, opacity: 0.85, marginTop: 4 }}>📅 {date} at {time}</div>
          </div>

          {/* Guest notice (if guest booking) */}
          {isGuest && (
            <div style={{
              background: '#fef9c3', border: '1px solid #fbbf24', borderRadius: 12,
              padding: '12px 16px', marginBottom: 14, display: 'flex', gap: 10, alignItems: 'flex-start',
            }}>
              <span style={{ fontSize: 18 }}>👤</span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13, color: '#92400e' }}>Guest Passenger</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#1c1917', marginTop: 2 }}>
                  {booking.guestName}
                </div>
                <div style={{ fontSize: 13, color: '#78716c', marginTop: 2 }}>
                  📱 {booking.guestPhone}
                </div>
                <div style={{ fontSize: 12, color: '#92400e', marginTop: 4 }}>
                  Booked by account: {booking.phone}
                </div>
              </div>
            </div>
          )}

          {/* Seat number */}
          <div style={{
            background: 'var(--red-50)', border: '2px solid var(--red-300)',
            borderRadius: 16, padding: '14px 20px', textAlign: 'center', marginBottom: 14,
          }}>
            <div style={{ fontSize: 11, color: 'var(--red-700)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Assigned Seat
            </div>
            <div style={{ fontSize: 44, fontWeight: 900, color: 'var(--red-700)', lineHeight: 1.1 }}>
              #{booking.seatNumber || 'TBA'}
            </div>
          </div>

          {/* QR + Reference */}
          <div style={{
            background: 'var(--bg-tertiary)', border: '1px solid var(--border-glass)',
            borderRadius: 16, padding: '14px 18px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14,
            marginBottom: 14,
          }}>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                Ticket Reference
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: 20, fontWeight: 900, letterSpacing: 3, color: 'var(--text-primary)', marginTop: 4 }}>
                #{shortRef}
              </div>
              <div style={{ fontSize: 12, color: 'var(--success)', marginTop: 6, fontWeight: 700 }}>
                ✓ Verified Boarding Pass
              </div>
            </div>
            <QRCodeSVG value={`SKIPQ-${shortRef}-${booking.phone}`} size={96} />
          </div>

          {/* Details list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {[
              { label: isGuest ? 'Booked by' : 'Passenger Phone', value: booking.phone },
              { label: 'Bus / Vehicle', value: booking.busName || `Bus #${booking.busId}` },
              { label: 'Payment',        value: booking.paymentStatus === 'rebooked_free' ? 'Free Transfer' : '✓ Paid' },
            ].map(({ label, value }) => (
              <div key={label} style={{
                display: 'flex', justifyContent: 'space-between', fontSize: 14,
                padding: '10px 0', borderBottom: '1px solid var(--red-100)',
              }}>
                <span style={{ color: 'var(--text-muted)' }}>{label}</span>
                <span style={{ fontWeight: 600 }}>{value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="modal-actions" style={{ marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
          <button className="btn btn-primary" onClick={handlePrint}>🖨️ Print Ticket</button>
        </div>
      </div>
    </div>
  );
}
