const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem('skipq-web-session') : null;
  const session = token ? JSON.parse(token) : null;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
    },
    ...init,
  });

  const data = await response.json().catch(() => ({}));

  // Auto-logout on 401 — fire a custom event that App.tsx listens to
  if (response.status === 401) {
    window.dispatchEvent(new CustomEvent('skipq:session-expired'));
    throw new Error((data as { message?: string }).message || 'Session expired. Please log in again.');
  }

  if (!response.ok) {
    throw new Error((data as { message?: string }).message || 'Request failed.');
  }

  return data as T;
}

export { API_BASE_URL };
