import { Link, useLocation } from 'react-router-dom';
import type { AuthSession } from '../lib/auth';

type SidebarProps = {
  session: AuthSession;
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
};

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function Sidebar({ session, isOpen, onClose, onLogout }: SidebarProps) {
  const location = useLocation();

  const isActive = (path: string) => location.pathname === path;

  const passengerLinks = [
    { path: '/', icon: '🏠', label: 'Home' },
    { path: '/bookings', icon: '🎫', label: 'My Bookings' },
    { path: '/support', icon: '💬', label: 'Support' },
  ];

  const agentLinks = [
    { path: '/', icon: '📋', label: 'Field Dashboard' },
    { path: '/support', icon: '💬', label: 'Support' },
  ];

  const adminLinks = [
    { path: '/', icon: '📊', label: 'Overview' },
    { path: '/bookings', icon: '🎫', label: 'Bookings' },
    { path: '/users', icon: '👥', label: 'Users' },
    { path: '/fleet', icon: '🚐', label: 'Fleet' },
    { path: '/tickets', icon: '🎧', label: 'Support Tickets' },
  ];

  const links =
    session.role === 'super_admin'
      ? adminLinks
      : session.role === 'agent'
        ? agentLinks
        : passengerLinks;

  const roleLabel =
    session.role === 'super_admin'
      ? 'Super Admin'
      : session.role === 'agent'
        ? 'Field Agent'
        : 'Passenger';

  const initials = (session.name
    ? session.name.trim().split(' ').map(w => w[0]).join('').slice(0, 2)
    : session.phone.slice(-2)
  ).toUpperCase();

  const firstName = session.name?.split(' ')[0] || null;

  return (
    <>
      <div
        className={`sidebar-overlay ${isOpen ? 'visible' : ''}`}
        onClick={onClose}
      />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        {/* Brand — logo only */}
        <div className="sidebar-brand">
          <div className="sidebar-brand-icon">
            <img src="/logo.png" alt="SkipQ Logo" />
          </div>
        </div>

        {/* Navigation */}
        <nav className="sidebar-nav">
          <div className="sidebar-section-label">Navigation</div>
          {links.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`sidebar-link ${isActive(link.path) ? 'active' : ''}`}
              onClick={onClose}
            >
              <span className="sidebar-link-icon">{link.icon}</span>
              {link.label}
            </Link>
          ))}

          <div className="sidebar-section-label" style={{ marginTop: 12 }}>Account</div>
          <Link
            to="/profile"
            className={`sidebar-link ${isActive('/profile') ? 'active' : ''}`}
            onClick={onClose}
          >
            <span className="sidebar-link-icon">👤</span>
            Profile
          </Link>
          <button className="sidebar-link" style={{ width: '100%', textAlign: 'left' }} onClick={onLogout}>
            <span className="sidebar-link-icon">🚪</span>
            Sign Out
          </button>
        </nav>

        {/* User card */}
        <div className="sidebar-user">
          <div className="sidebar-user-card">
            <div className="sidebar-avatar">{initials}</div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">
                {firstName ? `${getGreeting()}, ${firstName}!` : session.phone}
              </div>
              <div className="sidebar-user-role">
                {session.name ? `${session.phone} · ${roleLabel}` : roleLabel}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
