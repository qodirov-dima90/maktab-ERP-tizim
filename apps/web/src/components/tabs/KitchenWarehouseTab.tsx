'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';

export function KitchenWarehouseTab({ isLive }: { isLive: boolean }) {
  const [sub, setSub] = useState<'sufficiency' | 'stock' | 'inventory'>('sufficiency');
  const [days, setDays] = useState(1);
  const [shortages, setShortages] = useState([
    { itemId: 'g', name: 'Guruch', unit: 'kg', needed: 75.2, inStock: 60, diff: -15.2 },
  ]);
  const [sufficient, setSufficient] = useState([
    { itemId: 's', name: 'Sabzi', unit: 'kg', needed: 41, inStock: 90, diff: 49 },
    { itemId: 'm', name: "Mol go'shti", unit: 'kg', needed: 34.2, inStock: 40, diff: 5.8 },
    { itemId: 'p', name: 'Piyoz', unit: 'kg', needed: 13.7, inStock: 45, diff: 31.3 },
    { itemId: 'sut', name: 'Sut', unit: 'l', needed: 68.4, inStock: 75, diff: 6.6 },
  ]);
  const [items, setItems] = useState([
    { id: 'g', name: 'Guruch', unit: 'kg', balance: 60 },
    { id: 's', name: 'Sabzi', unit: 'kg', balance: 90 },
    { id: 'm', name: "Mol go'shti", unit: 'kg', balance: 40 },
    { id: 'p', name: 'Piyoz', unit: 'kg', balance: 45 },
    { id: 'y', name: "O'simlik yog'i", unit: 'l', balance: 32 },
    { id: 'sut', name: 'Sut', unit: 'l', balance: 75 },
  ]);
  const [mvItemId, setMvItemId] = useState('');
  const [mvType, setMvType] = useState<'IN' | 'OUT'>('IN');
  const [mvQty, setMvQty] = useState('20');
  const [mvReason, setMvReason] = useState('');
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  const load = async (d = days) => {
    if (!isLive) return;
    try {
      const [suff, its] = await Promise.all([api.kitchen.sufficiency(d), api.warehouse.items()]);
      setShortages(suff.shortages);
      setSufficient(suff.sufficient);
      setItems(its);
      if (its[0] && !mvItemId) setMvItemId(its[0].id);
    } catch {
      // keep demo
    }
  };

  useEffect(() => {
    void load(days);
  }, [isLive, days]);

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Oshxona va Ombor</h2>
          <p className="field-hint">684 porsiya bo&apos;yicha menyu kalkulyatsiyasi va kirim-chiqim (ledger) hisobi.</p>
        </div>
        <div className="sub-tabs" style={{ marginBottom: 0 }}>
          <button type="button" className={`btn-secondary ${sub === 'sufficiency' ? 'active' : ''}`} onClick={() => setSub('sufficiency')}>Etarlimi?</button>
          <button type="button" className={`btn-secondary ${sub === 'stock' ? 'active' : ''}`} onClick={() => setSub('stock')}>Kirim / Chiqim</button>
          <button type="button" className={`btn-secondary ${sub === 'inventory' ? 'active' : ''}`} onClick={() => setSub('inventory')}>Inventarizatsiya</button>
        </div>
      </div>

      {msg && <div className="alert-box alert-success" style={{ marginBottom: 12 }}>{msg}</div>}

      {sub === 'sufficiency' && (
        <>
          <div className="sub-tabs">
            {[1, 3, 5].map((d) => (
              <button key={d} type="button" className={`btn-secondary ${days === d ? 'active' : ''}`} onClick={() => setDays(d)}>
                {d === 1 ? 'Bugun' : `${d} kun`}
              </button>
            ))}
          </div>

          <div className="two-col">
            <div className="lesson-pill" style={{ gap: 8 }}>
              <strong style={{ color: '#ef4444', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <AlertTriangle size={16} /> Yetmaydi ({shortages.length})
              </strong>
              {shortages.length === 0 ? <div className="field-hint">Hammasi yetarli!</div> : shortages.map((s) => (
                <div key={s.itemId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong>{s.name}</strong>
                    <div className="field-hint">Kerak: {s.needed} {s.unit}, omborda: {s.inStock} {s.unit}</div>
                  </div>
                  <span className="badge badge-red">{s.diff} {s.unit}</span>
                </div>
              ))}
            </div>

            <div className="lesson-pill" style={{ gap: 8 }}>
              <strong style={{ color: '#10b981', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle2 size={16} /> Yetarli ({sufficient.length})
              </strong>
              {sufficient.map((s) => (
                <div key={s.itemId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong>{s.name}</strong>
                    <div className="field-hint">Kerak: {s.needed} {s.unit}, omborda: {s.inStock} {s.unit}</div>
                  </div>
                  <span className="badge badge-green">+{s.diff} {s.unit}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {sub === 'stock' && (
        <div className="two-col">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map((it) => (
              <div key={it.id} className="lesson-pill" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <strong>{it.name}</strong>
                <span className="badge badge-blue">{it.balance} {it.unit}</span>
              </div>
            ))}
          </div>
          <form
            className="lesson-pill"
            style={{ gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!isLive) { setMsg('Demo: harakat qayd etildi.'); return; }
              await api.warehouse.createMovement({ itemId: mvItemId || items[0].id, type: mvType, quantity: Number(mvQty), reason: mvReason || 'Oshxona / Yetkazib beruvchi' });
              setMsg('Ombor qoldig\'i yangilandi!');
              setMvReason('');
              await load();
            }}
          >
            <strong>Kirim yoki Chiqim</strong>
            <select className="select-input" value={mvType} onChange={(e) => setMvType(e.target.value as 'IN' | 'OUT')}>
              <option value="IN">Kirim (+)</option>
              <option value="OUT">Chiqim (-)</option>
            </select>
            <select className="select-input" value={mvItemId || items[0]?.id} onChange={(e) => setMvItemId(e.target.value)}>
              {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({it.balance} {it.unit})</option>)}
            </select>
            <input className="text-input" type="number" step="0.1" value={mvQty} onChange={(e) => setMvQty(e.target.value)} required />
            <input className="text-input" placeholder="Sabab / yetkazib beruvchi" value={mvReason} onChange={(e) => setMvReason(e.target.value)} />
            <button type="submit" className="btn-primary">Saqlash</button>
          </form>
        </div>
      )}

      {sub === 'inventory' && (
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const payload = Object.entries(counts)
              .filter(([, v]) => v !== '')
              .map(([itemId, v]) => ({ itemId, actualQuantity: Number(v), reason: 'Sanoq farqi' }));
            if (isLive && payload.length > 0) {
              const res = await api.warehouse.reconcile(payload);
              setMsg(`${res.adjustedCount} ta mahsulot qoldig'i yangilandi.`);
              await load();
            } else {
              setMsg('Demo: inventarizatsiya saqlandi.');
            }
          }}
        >
          {items.map((it) => (
            <div key={it.id} className="lesson-pill" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <strong>{it.name}</strong>
                <div className="field-hint">Dasturda: {it.balance} {it.unit}</div>
              </div>
              <input
                className="text-input"
                type="number"
                step="0.1"
                style={{ maxWidth: 130 }}
                placeholder={String(it.balance)}
                value={counts[it.id] ?? ''}
                onChange={(e) => setCounts((prev) => ({ ...prev, [it.id]: e.target.value }))}
              />
            </div>
          ))}
          <button type="submit" className="btn-primary" style={{ alignSelf: 'flex-end' }}>Shu miqdor bilan davom etish</button>
        </form>
      )}
    </section>
  );
}
