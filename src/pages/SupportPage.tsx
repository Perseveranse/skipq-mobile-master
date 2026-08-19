import { useEffect, useState } from 'react';
import { requestJson } from '../lib/api';
import type { AuthSession } from '../lib/auth';
import { TicketModal } from '../components/TicketModal';

const STATUS_CONFIG: Record<string, { label: string; badge: string; icon: string }> = {
  open:        { label: 'Open',        badge: 'badge-danger',  icon: '🔴' },
  in_progress: { label: 'In Progress', badge: 'badge-warning', icon: '🟡' },
  resolved:    { label: 'Resolved',    badge: 'badge-success', icon: '🟢' },
  closed:      { label: 'Closed',      badge: 'badge-neutral', icon: '⚫' },
};

export function SupportPage({ session }: { session: AuthSession }) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitMsg, setSubmitMsg] = useState('');

  useEffect(() => { fetchTickets(); }, []);

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const res = await requestJson<any>('/support/tickets');
      if (res.tickets) setTickets(res.tickets);
    } catch { /* silent */ } finally { setLoading(false); }
  };

  const handleSubmit = async (subject: string, message: string) => {
    await requestJson('/support/tickets', {
      method: 'POST',
      body: JSON.stringify({ subject, message })
    });
    setSubmitMsg('Your ticket has been submitted. We will reply shortly.');
    setModalOpen(false);
    fetchTickets();
  };

  const openCount = tickets.filter(t => t.status === 'open' || t.status === 'in_progress').length;

  return (
    <div className="fade-in">
      <div className="page-header flex justify-between items-center mb-24">
        <div>
          <div className="page-eyebrow">Help Centre</div>
          <h1>Support</h1>
          <p className="text-secondary">
            {openCount > 0 ? `${openCount} open ticket${openCount > 1 ? 's' : ''}` : 'All tickets resolved'}
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setModalOpen(true)}>+ New Ticket</button>
      </div>

      {submitMsg && (
        <div className="alert alert-success mb-20" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          ✅ {submitMsg}
          <button style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', fontSize: 18 }} onClick={() => setSubmitMsg('')}>×</button>
        </div>
      )}

      {/* Quick help cards */}
      <div className="stat-grid mb-24">
        {[
          { icon: '📞', title: 'Call Centre', desc: '0800-SKIPQ', sub: 'Weekdays · 8am – 6pm', color: 'var(--success-soft)', border: 'rgba(21,128,61,0.15)' },
          { icon: '💬', title: 'Live Chat',   desc: 'Open a ticket below', sub: 'We reply within the hour', color: 'var(--info-soft)', border: 'rgba(29,78,216,0.15)' },
          { icon: '📧', title: 'Email Us',    desc: 'support@skipq.app', sub: 'Response within 24h', color: 'var(--red-50)', border: 'var(--red-200)' },
        ].map(c => (
          <div key={c.title} className="glass-card" style={{
            textAlign: 'center', padding: '24px 16px',
            background: c.color, borderColor: c.border,
            cursor: 'default',
          }}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>{c.icon}</div>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 3, color: 'var(--text-primary)' }}>{c.title}</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 2 }}>{c.desc}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.sub}</div>
          </div>
        ))}
      </div>

      {/* Ticket list */}
      <div className="glass-card">
        <div className="glass-card-header mb-20">
          <h2>🎧 My Tickets</h2>
          <span className="badge badge-neutral">{tickets.length} total</span>
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Loading tickets...</div>
        ) : tickets.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">🎧</div>
            <h3>No Tickets Yet</h3>
            <p>Need help with a booking or have a question? Our friendly support team is here for you.</p>
            <button className="btn btn-primary mt-16" onClick={() => setModalOpen(true)}>+ Open a Support Ticket</button>
          </div>
        ) : (
          <div className="flex flex-col gap-16">
            {tickets.map(t => {
              const cfg = STATUS_CONFIG[t.status] || STATUS_CONFIG['open'];
              return (
                <div key={t.id} className="glass-card" style={{ padding: '20px 24px' }}>
                  {/* Ticket header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ fontWeight: 700, fontSize: 16 }}>{t.subject}</span>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                        🕐 {new Date(t.createdAt).toLocaleDateString('en-GH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                    <span className={`badge ${cfg.badge}`} style={{ marginLeft: 12, flexShrink: 0 }}>
                      {cfg.icon} {cfg.label}
                    </span>
                  </div>

                  {/* Message */}
                  <div style={{
                    padding: '12px 16px',
                    background: 'var(--bg-tertiary)',
                    borderRadius: 10,
                    fontSize: 14,
                    lineHeight: 1.6,
                    color: 'var(--text-secondary)',
                    borderLeft: '3px solid var(--red-300)',
                    marginBottom: t.adminNote ? 16 : 0
                  }}>
                    {t.message}
                  </div>

                  {/* Admin reply */}
                  {t.adminNote && (
                    <div style={{
                      marginTop: 12,
                      padding: '12px 16px',
                      background: 'var(--accent-soft)',
                      border: '1px solid rgba(245,158,11,0.25)',
                      borderRadius: 10,
                      fontSize: 14,
                      lineHeight: 1.6,
                    }}>
                      <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
                        🟡 Support Reply
                      </div>
                      {t.adminNote}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <TicketModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
