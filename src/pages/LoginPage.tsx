import { useEffect, useRef, useState } from 'react';
import { requestJson } from '../lib/api';
import type { AuthSession } from '../lib/auth';

const OTP_VALIDITY_SECONDS = 600; // 10 minutes

export function LoginPage({ onAuth }: { onAuth: (session: AuthSession) => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('passenger');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(OTP_VALIDITY_SECONDS);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = () => {
    setSecondsLeft(OTP_VALIDITY_SECONDS);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setSecondsLeft(s => {
        if (s <= 1) {
          clearInterval(timerRef.current!);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  useEffect(() => {
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, []);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await requestJson('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ phone, role, name: name.trim() })
      });
      if ((res as any).error) throw new Error((res as any).error);
      setStep(2);
      startTimer();
    } catch (err: any) {
      setError(err.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    setCode('');
    setLoading(true);
    try {
      const res = await requestJson('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ phone, role, name: name.trim() })
      });
      if ((res as any).error) throw new Error((res as any).error);
      startTimer();
    } catch (err: any) {
      setError(err.message || 'Failed to resend OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await requestJson<{ token: string; user?: { phone?: string; role?: string; name?: string } }>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ phone, code, role, name: name.trim() })
      });
      if ((res as any).error) throw new Error((res as any).error);
      if (timerRef.current) clearInterval(timerRef.current);
      const session: AuthSession = {
        token: res.token,
        phone: res.user?.phone || phone,
        role: (res.user?.role || role) as AuthSession['role'],
        name: res.user?.name || name.trim() || undefined,
      };
      onAuth(session);
    } catch (err: any) {
      setError(err.message || 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  const isExpired = step === 2 && secondsLeft === 0;
  const timerColor = secondsLeft <= 60 ? 'var(--danger)' : secondsLeft <= 120 ? '#ef4444' : 'var(--text-muted)';

  return (
    <div className="login-page fade-in">
      <div className="login-card glass-card">
        <div className="login-brand mb-24">
          <div className="brand-icon pulse">
            <img src="/logo.png" alt="SkipQ" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
          <h1 className="text-center font-bold text-lg mt-16">Welcome to SkipQ</h1>
          <p className="text-center text-sm text-muted mt-4">Ghana's Smart Bus Booking System</p>
        </div>

        {error && <div className="alert alert-danger mb-16">{error}</div>}

        {step === 1 ? (
          <form onSubmit={handleSendOtp}>
            <div className="form-group mb-16">
              <label className="form-label">Full Name *</label>
              <input
                type="text"
                className="form-input w-full"
                placeholder="e.g. Evelyn Avoxe"
                value={name}
                onChange={e => setName(e.target.value)}
                required
              />
            </div>
            <div className="form-group mb-16">
              <label className="form-label">Phone Number *</label>
              <input
                type="tel"
                className="form-input w-full"
                placeholder="e.g. 0241234567"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                required
              />
            </div>
            <div className="form-group mb-24">
              <label className="form-label">I am a...</label>
              <select
                className="form-select w-full"
                value={role}
                onChange={e => setRole(e.target.value)}
              >
                <option value="passenger">🧑 Passenger</option>
                <option value="agent">🦺 Field Agent</option>
                <option value="super_admin">🔧 Administrator</option>
              </select>
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={loading || !phone.trim() || !name.trim()}>
              {loading ? 'Sending...' : 'Send OTP →'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp}>
            <div className="form-group mb-16">
              <label className="form-label">Enter OTP Code</label>
              <input
                type="text"
                className="form-input w-full"
                placeholder="Enter 4-digit code"
                value={code}
                onChange={e => setCode(e.target.value)}
                maxLength={6}
                required
                autoFocus
                disabled={isExpired}
                style={{ letterSpacing: 6, fontSize: 22, textAlign: 'center', fontWeight: 700 }}
              />
            </div>

            {/* Countdown timer */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 20,
              padding: '10px 14px',
              background: 'var(--bg-tertiary)',
              borderRadius: 10,
              border: `1px solid ${isExpired ? 'var(--danger)' : 'var(--border-glass)'}`
            }}>
              <div>
                <div className="text-sm" style={{ color: 'var(--text-muted)' }}>Code sent to</div>
                <div style={{ fontWeight: 600 }}>{phone}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                {isExpired ? (
                  <div style={{ color: 'var(--danger)', fontWeight: 700, fontSize: 13 }}>⚠️ Expired</div>
                ) : (
                  <>
                    <div style={{ fontFamily: 'monospace', fontSize: 20, fontWeight: 900, color: timerColor }}>
                      {formatTime(secondsLeft)}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>remaining</div>
                  </>
                )}
              </div>
            </div>

            {isExpired ? (
              <div className="flex flex-col gap-8">
                <p className="text-sm text-center" style={{ color: 'var(--danger)', marginBottom: 8 }}>
                  Your OTP has expired. Please request a new one.
                </p>
                <button type="button" className="btn btn-primary w-full" onClick={handleResendOtp} disabled={loading}>
                  {loading ? 'Sending...' : '🔄 Resend OTP'}
                </button>
                <button type="button" className="btn btn-ghost w-full" onClick={() => setStep(1)}>
                  ← Change number
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-8">
                <button type="submit" className="btn btn-primary w-full" disabled={loading || !code.trim()}>
                  {loading ? 'Verifying...' : '✓ Verify & Login'}
                </button>
                <button type="button" className="btn btn-ghost w-full" onClick={handleResendOtp} disabled={loading}>
                  Didn't receive it? Resend
                </button>
                <button type="button" className="btn btn-ghost w-full" onClick={() => { setStep(1); if (timerRef.current) clearInterval(timerRef.current); }}>
                  ← Change number
                </button>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
