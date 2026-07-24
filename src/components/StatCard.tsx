type StatCardProps = {
  icon: string;
  label: string;
  value: string | number;
  color?: 'amber' | 'green' | 'red' | 'blue' | 'purple';
  trend?: string;
};

export function StatCard({ icon, label, value, color = 'amber', trend }: StatCardProps) {
  return (
    <div className="stat-card">
      <div className={`stat-card-icon ${color}`}>{icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="stat-card-label">{label}</div>
        <div className="stat-card-value">{value}</div>
        {trend && (
          <div style={{ fontSize: 11, color: 'var(--success)', marginTop: 4, fontWeight: 700 }}>
            {trend}
          </div>
        )}
      </div>
    </div>
  );
}
