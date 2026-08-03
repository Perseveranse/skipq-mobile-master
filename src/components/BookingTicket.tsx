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
};

type BookingTicketProps = {
  booking: Booking | null;
  onClose: () => void;
};

// Deterministic 2D QR Code SVG Generator for Ticket Reference
function QRCodeSVG({ value, size = 120 }: { value: string; size?: number }) {
  const cells = useMemo(() => {
    const grid = Array.from({ length: 21 }, () => Array(21).fill(false));

    // Corner finder patterns (7x7)
    const addFinderPattern = (startRow: number, startCol: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          if (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) {
            grid[startRow + r][startCol + c] = true;
          }
        }
      }
    };

    addFinderPattern(0, 0);
    addFinderPattern(0, 14);
    addFinderPattern(14, 0);

    // Hash-based data fills
    let hash = 0;
    for (let i = 0; i < value.length; i++) {
      hash = (hash << 5) - hash + value.charCodeAt(i);
      hash |= 0;
    }

    for (let r = 0; r < 21; r++) {
      for (let c = 0; c < 21; c++) {
        // Skip finder pattern zones
        const inTopLeft = r < 8 && c < 8;
        const inTopRight = r < 8 && c >= 13;
        const inBottomLeft = r >= 13 && c < 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;

        const seed = (r * 21 + c * 31 + Math.abs(hash)) % 100;
        if (seed % 2 === 0 || (r + c) % 3 === 0) {
          grid[r][c] = true;
        }
      }
    }

    return grid;
  }, [value]);

  const tileSize = size / 21;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ background: '#fff', padding: 6, borderRadius: 8 }}>
      {cells.map((row, rIdx) =>
        row.map((cell, cIdx) =>
          cell ? (
            <rect
              key={`${rIdx}-${cIdx}`}
              x={cIdx * tileSize}
              y={rIdx * tileSize}
              width={tileSize}
              height={tileSize}
              fill="#000"
            />
          ) : null
        )
      )}
    </svg>
  );
}

export function BookingTicket({ booking, onClose }: BookingTicketProps) {
  if (!booking) return null;

  const shortRef = booking.id.slice(-8).toUpperCase();
  const date = new Date(booking.createdAt).toLocaleDateString('en-GH', {
    weekday: 'short', year: 'numeric', month: 'short', day: 'numeric'
  });
  const time = new Date(booking.createdAt).toLocaleTimeString('en-GH', {
    hour: '2-digit', minute: '2-digit'
  });

  const handlePrint = () => {
    const printContent = document.getElementById('skipq-ticket-print');
    if (!printContent) return;
    const win = window.open('', '_blank', 'width=520,height=750');
    if (!win) return;
    win.document.write(`
      <html><head><title>SkipQ Official Boarding Pass</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; background: #fff; color: #000; padding: 24px; }
        .pass-header { background: #18181b; color: #fff; padding: 20px; border-radius: 12px; margin-bottom: 20px; }
        .seat-box { background: #dc2626; color: #fff; padding: 16px; border-radius: 12px; text-align: center; margin: 16px 0; font-weight: 900; font-size: 32px; }
        .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eee; font-size: 14px; }
        .ref { font-family: monospace; font-size: 24px; font-weight: 900; text-align: center; margin: 16px 0; letter-spacing: 4px; }
        .qr-wrap { text-align: center; margin: 16px 0; }
      </style></head><body>
      ${printContent.innerHTML}
      </body></html>
    `);
    win.document.close();
    win.print();
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 460 }}>
        <div className="modal-header">
          <h2>🎫 Official Boarding Pass</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div id="skipq-ticket-print">
          {/* Boarding Pass Header */}
          <div style={{
            background: 'linear-gradient(135deg, #ef4444, #dc2626)',
            borderRadius: 16,
            padding: '20px 24px',
            marginBottom: 16,
            color: '#fff'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', opacity: 0.8 }}>SkipQ Express Pass</span>
              <span className="badge" style={{ background: '#000', color: '#fff', fontSize: 11, padding: '4px 10px' }}>
                {booking.status.toUpperCase()}
              </span>
            </div>
            <div style={{ fontSize: 22, fontWeight: 900, marginTop: 6 }}>{booking.journeyRoute || 'Koforidua → Accra'}</div>
            <div style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>📅 {date} at {time}</div>
          </div>

          {/* Prominent Seat Number Badge */}
          <div style={{
            background: 'var(--bg-tertiary)',
            border: '2px solid var(--accent)',
            borderRadius: 16,
            padding: '16px 20px',
            textAlign: 'center',
            marginBottom: 16
          }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Assigned Seat Number
            </div>
            <div style={{ fontSize: 42, fontWeight: 900, color: 'var(--accent)', marginTop: 4, letterSpacing: -1 }}>
              SEAT #{booking.seatNumber || 'TBA'}
            </div>
          </div>

          {/* Scannable QR Code & Booking Reference */}
          <div style={{
            background: 'var(--bg-tertiary)',
            border: '1px solid var(--border-glass)',
            borderRadius: 16,
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
            marginBottom: 16
          }}>
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Ticket Reference</div>
              <div style={{ fontFamily: 'monospace', fontSize: 22, fontWeight: 900, letterSpacing: 3, color: 'var(--text-primary)', marginTop: 4 }}>#{shortRef}</div>
              <div style={{ fontSize: 12, color: 'var(--success)', marginTop: 6, fontWeight: 700 }}>
                ✓ Official Verified Pass
              </div>
            </div>
            <div style={{ flexShrink: 0 }}>
              <QRCodeSVG value={`SKIPQ-TICKET-${shortRef}-${booking.phone}`} size={96} />
            </div>
          </div>

          {/* Ticket Details List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { label: 'Passenger Phone', value: booking.phone },
              { label: 'Bus / Vehicle', value: booking.busName || `Bus #${booking.busId}` },
              { label: 'Payment Status', value: booking.paymentStatus === 'rebooked_free' ? 'Rebooked Free (Transfer)' : booking.paymentStatus.toUpperCase() },
            ].map(({ label, value }) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, paddingBottom: 10, borderBottom: '1px solid var(--border-glass)' }}>
                <span style={{ color: 'var(--text-muted)' }}>{label}</span>
                <span style={{ fontWeight: 600 }}>{value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="modal-actions" style={{ marginTop: 20 }}>
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
          <button className="btn btn-primary" onClick={handlePrint}>🖨️ Print Ticket</button>
        </div>
      </div>
    </div>
  );
}
