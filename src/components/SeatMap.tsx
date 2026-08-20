type SeatMapProps = {
  totalSeats: number;
  bookedCount: number;
  selectedSeat: number | null;
  onSelectSeat: (seat: number) => void;
};

export function SeatMap({ totalSeats, bookedCount, selectedSeat, onSelectSeat }: SeatMapProps) {
  const seats = Array.from({ length: totalSeats }, (_, i) => i + 1);

  return (
    <div className="seat-map-container">
      <div className="seat-map-bus">
        {/* Driver Dashboard & Cabin Front Header */}
        <div className="bus-cabin-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 20 }}>🧭</span>
            <div>
              <div style={{
                fontSize: 12, fontWeight: 800,
                textTransform: 'uppercase', letterSpacing: '0.10em',
                color: '#ffffff',
              }}>Driver & Cockpit</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.50)', marginTop: 2 }}>
                Front Windscreen
              </div>
            </div>
          </div>
          <div style={{
            background: 'rgba(250,204,21,0.18)',
            border: '1px solid rgba(250,204,21,0.40)',
            padding: '4px 12px', borderRadius: 20,
            fontSize: 11, fontWeight: 700,
            color: '#fde68a',
            letterSpacing: '0.04em',
          }}>
            Door 🚪
          </div>
        </div>

        {/* Scrollable Seat Grid */}
        <div className="seat-grid-scroll">
          <div className="seat-grid">
            {seats.map((seatNum) => {
              const isBooked = seatNum <= bookedCount;
              const isSelected = seatNum === selectedSeat;

              return (
                <button
                  key={seatNum}
                  type="button"
                  className={`seat ${isSelected ? 'selected' : isBooked ? 'taken' : 'available'}`}
                  onClick={() => !isBooked && onSelectSeat(seatNum)}
                  disabled={isBooked}
                  title={isBooked ? `Seat #${seatNum} (Already Booked)` : isSelected ? `Seat #${seatNum} (Selected)` : `Click to Select Seat #${seatNum}`}
                >
                  <span className="seat-num">{seatNum}</span>
                  <span className="seat-status-label">{isBooked ? 'Occupied' : isSelected ? 'Selected' : 'Available'}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Seat Legend */}
        <div className="seat-legend">
          <div className="seat-legend-item">
            <div className="seat-legend-dot avail" />
            <span>Available</span>
          </div>
          <div className="seat-legend-item">
            <div className="seat-legend-dot selected-dot" />
            <span>Your Seat</span>
          </div>
          <div className="seat-legend-item">
            <div className="seat-legend-dot taken-dot" />
            <span>Booked</span>
          </div>
        </div>
      </div>
    </div>
  );
}

