export type UserRole = 'passenger' | 'agent' | 'super_admin';

export type AuthSession = {
  token: string;
  phone: string;
  role: UserRole;
  name?: string;
};

const STORAGE_KEY = 'skipq-web-session';

export function getStoredSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;

  try {
    const session = JSON.parse(raw) as AuthSession;
    if (!session || !session.token || !session.phone) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    // Migrate old 'driver' role to 'agent'
    if ((session.role as string) === 'driver') {
      session.role = 'agent';
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
    return session;
  } catch {
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function saveSession(session: AuthSession) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
}
