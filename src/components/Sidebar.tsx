import { Link, useLocation } from 'react-router-dom';
import type { AuthSession } from '../lib/auth';

type SidebarProps = {
  session: AuthSession;
  isOpen: boolean;
  onClose: () => void;
  onLogout: () => void;
};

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

  return (
    <>
      <div
        className={`sidebar-overlay ${isOpen ? 'visible' : ''}`}
        onClick={onClose}
      />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-icon">SQ</div>
          <h2>SkipQ</h2>
        </div>

        <nav className="sidebar-nav">
          <div className="sidebar-section-label">Navigation</div>
          {links.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`sidebar-link ${isActive(link.path) ? 'active' : ''}`}
              onClick={onClose}
            >
              <span className="link-icon">{link.icon}</span>
              {link.label}
            </Link>
          ))}

          <div className="sidebar-section-label">Account</div>
          <Link
            to="/profile"
            className={`sidebar-link ${isActive('/profile') ? 'active' : ''}`}
            onClick={onClose}
          >
            <span className="link-icon">👤</span>
            Profile
          </Link>
          <button className="sidebar-link sidebar-link-button" onClick={onLogout}>
            <span className="link-icon">🚪</span>
            Logout
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-avatar">
              {(session.name ? session.name.trim().slice(0, 2) : session.phone.slice(-2)).toUpperCase()}
            </div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-phone" style={{ fontWeight: 700, color: '#fff' }}>
                {session.name || session.phone}
              </div>
              <div className="sidebar-user-role">{session.name ? `${session.phone} · ${roleLabel}` : roleLabel}</div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
