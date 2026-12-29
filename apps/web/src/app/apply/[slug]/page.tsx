'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';

export default function PublicApplyPage() {
  const params = useParams();
  const slug = String(params?.slug || 'novator');

  const [childName, setChildName] = useState('');
  const [targetGrade, setTargetGrade] = useState(5);
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('+998');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState<{ appNumber: string; schoolName: string; message: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.admissions.submitPublic(slug, {
        childName,
        targetGrade,
        parentName,
        parentPhone,
        notes,
      });
      setSubmitted(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ariza yuborishda xatolik');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand" style={{ padding: 0 }}>
          <span className="brand-mark">M</span>
          <div>
            <div>MaktabOS · Qabul</div>
            <div style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-muted)' }}>
              Maktab: {slug}
            </div>
          </div>
        </div>

        {submitted ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center', padding: '12px 0' }}>
            <CheckCircle2 size={44} color="#10b981" style={{ margin: '0 auto' }} />
            <h1 style={{ fontSize: '1.3rem', fontWeight: 800 }}>{submitted.message}</h1>
            <p className="field-hint">
              {submitted.schoolName} · Ariza raqamingiz: <strong>{submitted.appNumber}</strong>
            </p>
            <Link href="/" className="btn-primary" style={{ textDecoration: 'none' }}>Bosh sahifa</Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h1 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Qabul uchun onlayn ariza</h1>
            <p className="field-hint">Ro&apos;yxatdan o&apos;tmasdan ariza qoldiring — qabul bo&apos;limi siz bilan bog&apos;lanadi.</p>
            {error && <div className="alert-box alert-error">{error}</div>}

            <div className="field-group">
              <label htmlFor="child-name" className="field-label">Farzand F.I.Sh.</label>
              <input id="child-name" className="text-input" required value={childName} onChange={(e) => setChildName(e.target.value)} placeholder="Masalan: Karimov Ali" />
            </div>

            <div className="field-group">
              <label htmlFor="target-grade" className="field-label">Qaysi sinfga?</label>
              <select id="target-grade" className="select-input" value={targetGrade} onChange={(e) => setTargetGrade(Number(e.target.value))}>
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((g) => (
                  <option key={g} value={g}>{g}-sinf</option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label htmlFor="parent-name" className="field-label">Ota-ona ismi</label>
              <input id="parent-name" className="text-input" autoComplete="name" required value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="Masalan: Karimova Nodira" />
            </div>

            <div className="field-group">
              <label htmlFor="parent-phone" className="field-label">Telefon raqami</label>
              <input id="parent-phone" type="tel" className="text-input" autoComplete="tel" required value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} placeholder="+998901234567" />
            </div>

            <div className="field-group">
              <label htmlFor="notes" className="field-label">Qo&apos;shimcha izoh (ixtiyoriy)</label>
              <textarea id="notes" className="textarea-input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>

            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Yuborilmoqda...' : 'Ariza yuborish'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
