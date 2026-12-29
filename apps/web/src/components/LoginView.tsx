'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import type { Locale } from '@maktab/shared';
import { DICTIONARIES } from '@/lib/i18n';
import { api, saveSession } from '@/lib/api';

const DEMO_ACCOUNTS = [
  { login: 'director', label: 'Rahbariyat', desc: 'director / Demo1234!' },
  { login: 'ustoz', label: 'Ustoz', desc: 'ustoz / Demo1234!' },
  { login: 'otaona', label: 'Ota-ona', desc: 'otaona / Demo1234!' },
  { login: 'oquvchi', label: "O'quvchi", desc: 'oquvchi / Demo1234!' },
];

export function LoginView() {
  const router = useRouter();
  const [locale, setLocale] = useState<Locale>('uz-Latn');
  const t = DICTIONARIES[locale];

  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Forced password change step
  const [mustChange, setMustChange] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [newPassError, setNewPassError] = useState('');

  // Forgot password SMS OTP modal (<dialog>)
  const otpDialogRef = useRef<HTMLDialogElement>(null);
  const otpFormRef = useRef<HTMLFormElement>(null);
  const otpInputRef = useRef<HTMLInputElement>(null);
  const otpAbortRef = useRef<AbortController | null>(null);
  const [otpStep, setOtpStep] = useState<'phone' | 'verify'>('phone');
  const [otpPhone, setOtpPhone] = useState('+998');
  const [otpCode, setOtpCode] = useState('');
  const [otpNewPass, setOtpNewPass] = useState('');
  const [otpMsg, setOtpMsg] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);

  const stopSmsOtpListener = () => {
    if (otpAbortRef.current) {
      otpAbortRef.current.abort();
      otpAbortRef.current = null;
    }
  };

  const startSmsOtpListener = async () => {
    if (typeof window === 'undefined' || !('OTPCredential' in window)) return;
    stopSmsOtpListener();
    const ac = new AbortController();
    otpAbortRef.current = ac;
    try {
      const cred = await (navigator.credentials as unknown as {
        get: (opts: { otp: { transport: string[] }; signal: AbortSignal }) => Promise<{ code: string } | null>;
      }).get({ otp: { transport: ['sms'] }, signal: ac.signal });
      if (!cred) return;
      setOtpCode(cred.code);
      if (otpInputRef.current) otpInputRef.current.value = cred.code;
      otpFormRef.current?.requestSubmit();
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
    }
  };

  useEffect(() => {
    if (otpStep === 'verify') {
      void startSmsOtpListener();
    } else {
      stopSmsOtpListener();
    }
    return () => stopSmsOtpListener();
  }, [otpStep]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.auth.login(login, password);
      saveSession(res.accessToken, res.user);
      if (res.mustChangePassword) {
        setMustChange(true);
      } else {
        router.push('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kirishda xatolik');
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewPassError('');
    if (newPassword.length < 8) {
      setNewPassError("Parol kamida 8 ta belgidan iborat bo'lishi kerak");
      return;
    }
    setLoading(true);
    try {
      await api.auth.changePassword(newPassword);
      router.push('/');
    } catch (err) {
      setNewPassError(err instanceof Error ? err.message : 'Parolni saqlashda xatolik');
    } finally {
      setLoading(false);
    }
  };

  const openOtpDialog = () => {
    setOtpStep('phone');
    setOtpMsg('');
    setOtpErr('');
    setOtpCode('');
    setOtpNewPass('');
    otpDialogRef.current?.showModal();
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpErr('');
    setOtpMsg('');
    setOtpBusy(true);
    try {
      await api.auth.requestOtp(otpPhone);
      setOtpMsg('Agar raqam tizimda mavjud bo\'lsa, SMS kod yuborildi.');
      setOtpStep('verify');
    } catch (err) {
      setOtpErr(err instanceof Error ? err.message : 'Kod yuborishda xatolik');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    stopSmsOtpListener();
    setOtpErr('');
    setOtpBusy(true);
    try {
      await api.auth.verifyOtp(otpPhone, otpCode, otpNewPass);
      setOtpMsg('Parol yangilandi! Endi yangi parol bilan kiring.');
      setTimeout(() => {
        otpDialogRef.current?.close();
      }, 900);
    } catch (err) {
      setOtpErr(err instanceof Error ? err.message : 'Tasdiqlashda xatolik');
    } finally {
      setOtpBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="brand" style={{ padding: 0 }}>
            <span className="brand-mark">M</span>
            <div>
              <div>{t.appName}</div>
              <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                {t.common.demoBanner}
              </div>
            </div>
          </div>

          <select
            aria-label={t.settings.language}
            className="select-input"
            style={{ width: 'auto', padding: '6px 10px', fontSize: '0.82rem' }}
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
          >
            <option value="uz-Latn">O&apos;z</option>
            <option value="uz-Cyrl">Ўз</option>
            <option value="ru">RU</option>
            <option value="en">EN</option>
          </select>
        </div>

        {!mustChange ? (
          <>
            <div>
              <h1 style={{ fontSize: '1.4rem', fontWeight: 800 }}>{t.auth.signIn}</h1>
              <p className="field-hint" style={{ marginTop: 4 }}>
                Login va parolingizni kiriting.
              </p>
            </div>

            {error && <div className="alert-box alert-error">{error}</div>}

            <form onSubmit={handleSignIn} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field-group">
                <label htmlFor="login-username" className="field-label">
                  {t.auth.loginLabel}
                </label>
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  className="text-input"
                  autoComplete="username"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  enterKeyHint="next"
                  required
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  placeholder="masalan: director"
                />
              </div>

              <div className="field-group">
                <label htmlFor="login-password" className="field-label">
                  {t.auth.passwordLabel}
                </label>
                <div className="password-row">
                  <input
                    id="login-password"
                    name="password"
                    type={showPass ? 'text' : 'password'}
                    className="text-input"
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    aria-label={showPass ? t.auth.hidePassword : t.auth.showPassword}
                    onClick={() => setShowPass((s) => !s)}
                  >
                    {showPass ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? '...' : t.auth.signIn}
              </button>
            </form>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.86rem' }}>
              <button
                type="button"
                onClick={openOtpDialog}
                style={{ background: 'none', border: 'none', color: 'var(--role-header)', fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              >
                <KeyRound size={15} />
                {t.auth.forgotPassword}
              </button>

              <button
                type="button"
                onClick={() => router.push('/')}
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontWeight: 600, cursor: 'pointer' }}
              >
                {t.auth.enterOfflineDemo} →
              </button>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <div className="field-hint" style={{ marginBottom: 8 }}>{t.auth.demoQuickFill}:</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.login}
                    type="button"
                    className="btn-secondary"
                    style={{ textAlign: 'left', padding: '8px 10px' }}
                    onClick={() => {
                      setLogin(acc.login);
                      setPassword('Demo1234!');
                    }}
                  >
                    <div style={{ fontSize: '0.85rem', fontWeight: 700 }}>{acc.label}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{acc.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ShieldCheck size={22} color="#10b981" />
              <h1 style={{ fontSize: '1.3rem', fontWeight: 800 }}>{t.auth.changePasswordTitle}</h1>
            </div>
            <p className="field-hint">
              Maktab bergan vaqtinchalik parolni shaxsiy parolingizga almashtiring.
            </p>
            {newPassError && <div className="alert-box alert-error">{newPassError}</div>}
            <div className="field-group">
              <label htmlFor="new-password" className="field-label">{t.auth.newPasswordLabel}</label>
              <input
                id="new-password"
                name="new-password"
                type="password"
                className="text-input"
                autoComplete="new-password"
                minLength={8}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? '...' : t.auth.savePassword}
            </button>
          </form>
        )}
      </div>

      {/* Native Modal Dialog for Forgot Password SMS OTP */}
      <dialog
        ref={otpDialogRef}
        className="maktab-dialog"
        aria-labelledby="otp-dialog-title"
        onClose={() => {
          stopSmsOtpListener();
          if (otpDialogRef.current) otpDialogRef.current.returnValue = '';
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 id="otp-dialog-title" style={{ fontSize: '1.2rem', fontWeight: 800 }}>
            {t.auth.otpTitle}
          </h1>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => otpDialogRef.current?.close()}
          >
            {t.common.close}
          </button>
        </div>

        {otpMsg && <div className="alert-box alert-success">{otpMsg}</div>}
        {otpErr && <div className="alert-box alert-error">{otpErr}</div>}

        {otpStep === 'phone' ? (
          <form onSubmit={handleSendOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field-group">
              <label htmlFor="otp-phone" className="field-label">Telefon raqam</label>
              <p id="otp-phone-hint" className="field-hint">{t.auth.otpPhoneHint}</p>
              <input
                id="otp-phone"
                name="phone"
                type="tel"
                className="text-input"
                autoComplete="tel"
                aria-describedby="otp-phone-hint"
                autoFocus
                required
                value={otpPhone}
                onChange={(e) => setOtpPhone(e.target.value)}
                placeholder="+998901234567"
              />
            </div>
            <button type="submit" className="btn-primary" disabled={otpBusy}>
              {otpBusy ? '...' : t.auth.sendCode}
            </button>
          </form>
        ) : (
          <form ref={otpFormRef} onSubmit={handleVerifyOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field-group">
              <label htmlFor="otp-input" className="field-label">Tasdiqlash kodi</label>
              {/* Hint placed above input so autofill popovers/keyboard never obscure it */}
              <p id="otp-format-hint" className="field-hint">{t.auth.otpCodeHint}</p>
              <input
                ref={otpInputRef}
                id="otp-input"
                name="otp"
                type="text"
                className="text-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                aria-describedby="otp-format-hint"
                autoFocus
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>

            <div className="field-group">
              <label htmlFor="otp-new-password" className="field-label">{t.auth.newPasswordLabel}</label>
              <input
                id="otp-new-password"
                name="new-password"
                type="password"
                className="text-input"
                autoComplete="new-password"
                minLength={8}
                required
                value={otpNewPass}
                onChange={(e) => setOtpNewPass(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setOtpStep('phone')}>
                Qayta yuborish
              </button>
              <button type="submit" className="btn-primary" style={{ flex: 1 }} disabled={otpBusy}>
                {otpBusy ? '...' : t.auth.verifyAndReset}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
