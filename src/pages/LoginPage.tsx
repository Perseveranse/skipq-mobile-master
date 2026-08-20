import { useEffect, useRef, useState } from 'react';
import { requestJson } from '../lib/api';
import type { AuthSession } from '../lib/auth';

const OTP_VALIDITY_SECONDS = 300; // 5 minutes

type Step = 'phone' | 'otp' | 'register';

const STEP_META: Record<Step, { number: number; emoji: string; title: string; subtitle: string }> = {
  phone:    { number: 1, emoji: '📱', title: 'Enter your phone number', subtitle: "We'll send you a quick verification code to get started." },
  otp:      { number: 2, emoji: '🔐', title: 'Enter your verification code', subtitle: 'Check your SMS — we sent a 6-digit code to your number.' },
  register: { number: 3, emoji: '👤', title: 'Complete your profile', subtitle: 'Just this once! Future logins only need your phone number.' },
};

export function LoginPage({ onAuth }: { onAuth: (session: AuthSession) => void }) {
  const [step, setStep]         = useState<Step>('phone');
  const [phone, setPhone]       = useState('');
  const [code, setCode]         = useState('');
  const [name, setName]         = useState('');
  const [ghanaCard, setGhanaCard] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(OTP_VALIDITY_SECONDS);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = () => {
    setSecondsLeft(OTP_VALIDITY_SECONDS);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setSecondsLeft(s => {
        if (s <= 1) { clearInterval(timerRef.current!); return 0; }
        return s - 1;
      });
    }, 1000);
  };

  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
  };

  // ── Step 1: Send OTP ──────────────────────────────────────────────────────
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await requestJson('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      setStep('otp');
      startTimer();
    } catch (err: any) {
      setError(err.message || 'Oops! We could not send an OTP right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError(''); setCode(''); setLoading(true);
    try {
      await requestJson('/auth/send-otp', { method: 'POST', body: JSON.stringify({ phone }) });
      startTimer();
    } catch (err: any) {
      setError(err.message || 'Could not resend OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2: Verify OTP ───────────────────────────────────────────────────
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await requestJson<any>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ phone, code }),
      });
      if (timerRef.current) clearInterval(timerRef.current);

      if (res.needsRegistration) {
        setStep('register');
        return;
      }

      onAuth({
        token: res.token,
        phone: res.user?.phone || phone,
        role: res.user?.role || 'passenger',
        name: res.user?.name || undefined,
      });
    } catch (err: any) {
      setError(err.message || 'That code doesn\'t match. Please double-check and try again.');
    } finally {
      setLoading(false);
    }
  };

  // ── Step 3: Complete Registration ─────────────────────────────────────────
  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cardUpper = ghanaCard.trim().toUpperCase();
    const ghanaCardPattern = /^GHA-[0-9A-Z]{9}-[0-9]$/;
    if (!ghanaCardPattern.test(cardUpper)) {
      setError('Invalid Ghana Card format. Expected: GHA-123456789-0');
      return;
    }

    // Full name: require at least first + last name
    const nameParts = name.trim().split(/\s+/).filter(Boolean);
    if (nameParts.length < 2) {
      setError('Please enter your full name — both first and last name are required.');
      return;
    }

    setLoading(true);
    try {
      const res = await requestJson<any>('/auth/complete-registration', {
        method: 'POST',
        body: JSON.stringify({ phone, name: name.trim(), ghanaCard: cardUpper }),
      });
      onAuth({
        token: res.token,
        phone: res.user?.phone || phone,
        role: res.user?.role || 'passenger',
        name: res.user?.name || name.trim(),
      });
    } catch (err: any) {
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isExpired = step === 'otp' && secondsLeft === 0;
  const timerColor = secondsLeft <= 60 ? 'var(--danger)' : secondsLeft <= 120 ? '#ef4444' : 'var(--text-muted)';
  const meta = STEP_META[step];
  const steps: Step[] = ['phone', 'otp', 'register'];
  const currentIdx = steps.indexOf(step);

  return (
    <div className="login-page fade-in">
      <div className="login-card">

        {/* Brand */}
        <div className="login-brand mb-24">
          <div className="brand-icon pulse">
            <img src="/logo.png" alt="SkipQ" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
          <h1 className="text-center font-bold mt-16" style={{ fontSize: 22, color: 'var(--red-900)' }}>
            Welcome to SkipQ
          </h1>
          <p className="text-center text-sm text-muted mt-4">Ghana's Smart Bus Booking System 🚌</p>
        </div>

        {/* Step Indicator */}
        <div className="step-indicator mb-24">
          {steps.map((s, i) => {
            const isDone = currentIdx > i;
            const isActive = currentIdx === i;
            return (
              <div key={s} style={{ display: 'flex', alignItems: 'center' }}>
                <div className={`step-dot ${isDone ? 'done' : isActive ? 'active' : 'pending'}`}>
                  {isDone ? '✓' : i + 1}
                </div>
                {i < steps.length - 1 && (
                  <div className={`step-line ${isDone ? 'done' : ''}`} />
                )}
              </div>
            );
          })}
        </div>

        {/* Step label */}
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>{meta.emoji}</div>
          <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>
            {meta.title}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5, maxWidth: 320, margin: '0 auto' }}>
            {meta.subtitle}
          </div>
        </div>

        {error && <div className="alert alert-danger mb-16">⚠️ {error}</div>}

        {/* ── STEP 1: Phone entry ── */}
        {step === 'phone' && (
          <form onSubmit={handleSendOtp}>
            <div className="form-group mb-24">
              <label className="form-label">Your Phone Number</label>
              <input
                type="tel"
                className="form-input w-full"
                placeholder="e.g. 0241234567"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                required
                autoFocus
              />
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                📌 Use the phone number you'll use for all bookings
              </div>
            </div>

            <button type="submit" className="btn btn-primary w-full btn-lg"
              disabled={loading || !phone.trim()}>
              {loading
                ? <><span style={{ display: 'inline-block', animation: 'pulse 1s infinite' }}>⏳</span> Sending code...</>
                : 'Send My Verification Code →'
              }
            </button>
          </form>
        )}

        {/* ── STEP 2: OTP verification ── */}
        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp}>
            <div className="form-group mb-16">
              <label className="form-label">6-Digit Code</label>
              <input
                type="text"
                className="form-input w-full"
                placeholder="• • • • • •"
                value={code}
                onChange={e => setCode(e.target.value)}
                maxLength={6}
                required
                autoFocus
                disabled={isExpired}
                style={{ letterSpacing: 8, fontSize: 24, textAlign: 'center', fontWeight: 800, fontFamily: 'monospace' }}
              />
            </div>

            {/* Timer */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: 20, padding: '12px 16px',
              background: isExpired ? 'var(--red-50)' : '#f9fafb',
              borderRadius: 12,
              border: `1.5px solid ${isExpired ? 'var(--danger)' : 'var(--red-100)'}`,
            }}>
              <div>
                <div className="text-sm" style={{ color: 'var(--text-muted)', marginBottom: 2 }}>Code sent to</div>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{phone}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                {isExpired ? (
                  <div style={{ color: 'var(--danger)', fontWeight: 700, fontSize: 13 }}>⚠️ Expired</div>
                ) : (
                  <>
                    <div style={{ fontFamily: 'monospace', fontSize: 22, fontWeight: 900, color: timerColor, lineHeight: 1 }}>
                      {formatTime(secondsLeft)}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>remaining</div>
                  </>
                )}
              </div>
            </div>

            {isExpired ? (
              <div className="flex flex-col gap-8">
                <button type="button" className="btn btn-primary w-full" onClick={handleResendOtp} disabled={loading}>
                  {loading ? 'Sending...' : '🔄 Resend a New Code'}
                </button>
                <button type="button" className="btn btn-ghost w-full" onClick={() => setStep('phone')}>
                  ← Use a different number
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-8">
                <button type="submit" className="btn btn-primary w-full btn-lg" disabled={loading || !code.trim()}>
                  {loading ? 'Checking code...' : '✓ Verify & Continue'}
                </button>
                <button type="button" className="btn btn-ghost w-full" onClick={handleResendOtp} disabled={loading}>
                  Didn't receive it? Resend
                </button>
                <button type="button" className="btn btn-ghost w-full"
                  onClick={() => { setStep('phone'); if (timerRef.current) clearInterval(timerRef.current); }}>
                  ← Change number
                </button>
              </div>
            )}
          </form>
        )}

        {/* ── STEP 3: One-time registration ── */}
        {step === 'register' && (
          <form onSubmit={handleCompleteRegistration}>
            <div className="form-group mb-16">
              <label className="form-label">Full Name <span style={{ color: 'var(--red-500)' }}>*</span></label>
              <input
                type="text"
                className="form-input w-full"
                placeholder="e.g. Evelyn Avoxe"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                autoFocus
              />
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                ✏️ Enter exactly as it appears on your Ghana Card (First &amp; Last name)
              </div>
            </div>

            <div className="form-group mb-8">
              <label className="form-label">Ghana Card Number <span style={{ color: 'var(--red-500)' }}>*</span></label>
              <input
                type="text"
                className="form-input w-full"
                placeholder="GHA-123456789-0"
                value={ghanaCard}
                onChange={e => setGhanaCard(e.target.value.toUpperCase())}
                required
                maxLength={17}
                style={{ letterSpacing: 2, fontFamily: 'monospace', fontSize: 16 }}
              />
              {/* Live format feedback */}
              {ghanaCard.trim().length > 0 && (() => {
                const ok = /^GHA-[0-9A-Z]{9}-[0-9]$/.test(ghanaCard.trim().toUpperCase());
                return (
                  <div style={{
                    fontSize: 12, marginTop: 6, fontWeight: 600,
                    color: ok ? 'var(--success)' : 'var(--danger)',
                  }}>
                    {ok ? '✓ Valid Ghana Card format' : '✗ Format: GHA-123456789-0'}
                  </div>
                );
              })()}
              {ghanaCard.trim().length === 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
                  Format: GHA-123456789-0
                </div>
              )}
            </div>

            <div style={{
              background: 'var(--red-50)', border: '1px solid var(--red-100)',
              borderRadius: 10, padding: '12px 14px', marginBottom: 20, fontSize: 13,
              color: 'var(--text-muted)', display: 'flex', gap: 10, alignItems: 'flex-start',
            }}>
              <span>🔒</span>
              <span>Your Ghana Card is used <strong>only</strong> for one-time identity verification. It is securely stored and never shared with third parties.</span>
            </div>

            <button type="submit" className="btn btn-primary w-full btn-lg"
              disabled={loading || name.trim().split(/\s+/).filter(Boolean).length < 2 || !/^GHA-[0-9A-Z]{9}-[0-9]$/.test(ghanaCard.trim().toUpperCase())}>
              {loading ? 'Creating your account...' : '🎉 Complete Registration'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
