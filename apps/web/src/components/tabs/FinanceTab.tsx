'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CreditCard, Plus } from 'lucide-react';
import { api } from '@/lib/api';

const fmtUzs = (v: number) => `${v.toLocaleString('uz-UZ')} so'm`;

export function FinanceTab({ isLive }: { isLive: boolean }) {
  const [sub, setSub] = useState<'summary' | 'invoices' | 'expenses'>('summary');
  const [summary, setSummary] = useState({
    totalBilled: 16800000,
    totalCollected: 10400000,
    totalDebt: 6400000,
    overdueDebt: 4200000,
    totalExpenses: 5250000,
    netResult: 5150000,
    debtorsCount: 2,
    byMethod: { PAYME: 4200000, CASH: 4200000, CLICK: 2000000 } as Record<string, number>,
    debtors: [
      { invoiceId: 'd1', studentName: 'Ismoilova Zarina', className: '5-A', month: '2026-12', remaining: 4200000, status: 'OVERDUE' },
      { invoiceId: 'd2', studentName: 'Hasanov Bobur', className: '5-A', month: '2026-12', remaining: 2200000, status: 'PARTIAL' },
    ],
  });
  const [invoices, setInvoices] = useState<Array<{ id: string; studentName: string; className: string; month: string; amount: number; paidAmount: number; remaining: number; status: string }>>([
    { id: 'i1', studentName: 'Abdullayev Sardor', className: '5-A', month: '2026-12', amount: 4200000, paidAmount: 4200000, remaining: 0, status: 'PAID' },
    { id: 'i2', studentName: 'Hasanov Bobur', className: '5-A', month: '2026-12', amount: 4200000, paidAmount: 2000000, remaining: 2200000, status: 'PARTIAL' },
    { id: 'i3', studentName: 'Ismoilova Zarina', className: '5-A', month: '2026-12', amount: 4200000, paidAmount: 0, remaining: 4200000, status: 'OVERDUE' },
  ]);
  const [expenses, setExpenses] = useState<Array<{ id: string; category: string; title: string; amount: number }>>([
    { id: 'e1', category: 'UTILITIES', title: "Elektr va gaz to'lovi (Dekabr)", amount: 1850000 },
    { id: 'e2', category: 'SUPPLIES', title: 'Oshxona mahsulotlari xaridi', amount: 3400000 },
  ]);

  const [genMonth, setGenMonth] = useState('2027-01');
  const [genAmount, setGenAmount] = useState(4200000);
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Payment modal
  const payDialogRef = useRef<HTMLDialogElement>(null);
  const [selectedInv, setSelectedInv] = useState<{ id: string; studentName: string; remaining: number } | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('PAYME');

  const loadData = async () => {
    if (!isLive) return;
    try {
      const [s, inv, ex] = await Promise.all([api.finance.summary(), api.finance.invoices(), api.finance.expenses()]);
      setSummary(s);
      setInvoices(inv);
      setExpenses(ex);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Yuklashda xato');
    }
  };

  useEffect(() => {
    void loadData();
  }, [isLive]);

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Moliya (Payme / Click / Uzum)</h2>
          <p className="field-hint">Oylik fakturalar, qarzdorlik, to&apos;lov usullari va xarajatlar nazorati.</p>
        </div>
        <div className="sub-tabs" style={{ marginBottom: 0 }}>
          <button type="button" className={`btn-secondary ${sub === 'summary' ? 'active' : ''}`} onClick={() => setSub('summary')}>Umumiy</button>
          <button type="button" className={`btn-secondary ${sub === 'invoices' ? 'active' : ''}`} onClick={() => setSub('invoices')}>Fakturalar</button>
          <button type="button" className={`btn-secondary ${sub === 'expenses' ? 'active' : ''}`} onClick={() => setSub('expenses')}>Xarajatlar</button>
        </div>
      </div>

      {msg && <div className="alert-box alert-success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="alert-box alert-error" style={{ marginBottom: 12 }}>{err}</div>}

      {sub === 'summary' && (
        <>
          <div className="kpi-grid" style={{ marginBottom: 16 }}>
            <div className="lesson-pill"><div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{fmtUzs(summary.totalBilled)}</div><div className="kpi-label">Yozilgan</div></div>
            <div className="lesson-pill"><div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#10b981' }}>{fmtUzs(summary.totalCollected)}</div><div className="kpi-label">Yig&apos;ilgan</div></div>
            <div className="lesson-pill"><div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#ef4444' }}>{fmtUzs(summary.totalDebt)}</div><div className="kpi-label">Jami qarz ({summary.debtorsCount} ta)</div></div>
            <div className="lesson-pill"><div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{fmtUzs(summary.totalExpenses)}</div><div className="kpi-label">Xarajatlar</div></div>
            <div className="lesson-pill"><div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{fmtUzs(summary.netResult)}</div><div className="kpi-label">Sof natija</div></div>
          </div>

          <div className="two-col">
            <div className="lesson-pill" style={{ gap: 8 }}>
              <strong>To&apos;lov usullari</strong>
              {Object.entries(summary.byMethod).map(([m, amt]) => (
                <div key={m} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                  <span>{m}</span>
                  <strong>{fmtUzs(amt)}</strong>
                </div>
              ))}
            </div>
            <div className="lesson-pill" style={{ gap: 8 }}>
              <strong>Qarzdorlar</strong>
              {summary.debtors.slice(0, 5).map((d) => (
                <div key={d.invoiceId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                  <span>{d.studentName} ({d.className})</span>
                  <span className="badge badge-red">{fmtUzs(d.remaining)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {sub === 'invoices' && (
        <>
          <form
            className="lesson-pill"
            style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginBottom: 14 }}
            onSubmit={async (e) => {
              e.preventDefault();
              setMsg(''); setErr('');
              try {
                if (isLive) {
                  const res = await api.finance.generateMonthly(genMonth, genAmount);
                  setMsg(`${res.month} oyi uchun ${res.createdCount} ta faktura yaratildi.`);
                  await loadData();
                } else {
                  setMsg(`Demo: ${genMonth} oyi uchun oylik fakturalar yaratildi.`);
                }
              } catch (ex) {
                setErr(ex instanceof Error ? ex.message : 'Xato');
              }
            }}
          >
            <input className="text-input" style={{ maxWidth: 160 }} value={genMonth} onChange={(e) => setGenMonth(e.target.value)} placeholder="2027-01" required />
            <input className="text-input" style={{ maxWidth: 180 }} type="number" value={genAmount} onChange={(e) => setGenAmount(Number(e.target.value))} required />
            <button type="submit" className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Plus size={15} /> Oylik fakturalarni yozish
            </button>
          </form>

          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Fakturalar">
            <table className="grade-table">
              <thead>
                <tr><th>O&apos;quvchi</th><th>Sinf</th><th>Oy</th><th>Summa</th><th>To&apos;langan</th><th>Qarz</th><th>Holat</th><th></th></tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <th>{inv.studentName}</th>
                    <td>{inv.className}</td>
                    <td>{inv.month}</td>
                    <td>{fmtUzs(inv.amount)}</td>
                    <td>{fmtUzs(inv.paidAmount)}</td>
                    <td>{fmtUzs(inv.remaining)}</td>
                    <td><span className={`badge ${inv.status === 'PAID' ? 'badge-green' : inv.status === 'OVERDUE' ? 'badge-red' : 'badge-orange'}`}>{inv.status}</span></td>
                    <td>
                      {inv.remaining > 0 && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          onClick={() => {
                            setSelectedInv({ id: inv.id, studentName: inv.studentName, remaining: inv.remaining });
                            setPayAmount(String(inv.remaining));
                            payDialogRef.current?.showModal();
                          }}
                        >
                          <CreditCard size={13} /> To&apos;lash
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {sub === 'expenses' && (
        <div className="two-col">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {expenses.map((ex) => (
              <div key={ex.id} className="lesson-pill" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>{ex.title}</strong>
                  <div className="field-hint">{ex.category}</div>
                </div>
                <span className="badge badge-orange">{fmtUzs(ex.amount)}</span>
              </div>
            ))}
          </div>
          <form
            className="lesson-pill"
            style={{ gap: 10 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!expTitle.trim() || !Number(expAmount)) return;
              try {
                if (isLive) {
                  await api.finance.createExpense({ category: 'SUPPLIES', title: expTitle.trim(), amount: Number(expAmount) });
                  await loadData();
                } else {
                  setExpenses((prev) => [{ id: `ex-${Date.now()}`, category: 'SUPPLIES', title: expTitle.trim(), amount: Number(expAmount) }, ...prev]);
                }
                setExpTitle(''); setExpAmount('');
                setMsg('Xarajat kiritildi!');
              } catch (ex) {
                setErr(ex instanceof Error ? ex.message : 'Xato');
              }
            }}
          >
            <strong>Yangi xarajat</strong>
            <input className="text-input" placeholder="Xarajat nomi" value={expTitle} onChange={(e) => setExpTitle(e.target.value)} required />
            <input className="text-input" type="number" placeholder="Summa (so'm)" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} required />
            <button type="submit" className="btn-primary">Saqlash</button>
          </form>
        </div>
      )}

      <dialog ref={payDialogRef} className="maktab-dialog" aria-labelledby="pay-title" onClose={() => { if (payDialogRef.current) payDialogRef.current.returnValue = ''; }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1 id="pay-title" style={{ fontSize: '1.15rem', fontWeight: 800 }}>To&apos;lov qabul qilish</h1>
          <button type="button" className="btn-secondary" onClick={() => payDialogRef.current?.close()}>Yopish</button>
        </div>
        {selectedInv && (
          <form
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                if (isLive) {
                  await api.finance.payInvoice(selectedInv.id, Number(payAmount), payMethod);
                  await loadData();
                } else {
                  setInvoices((prev) => prev.map((x) => x.id === selectedInv.id ? { ...x, paidAmount: x.paidAmount + Number(payAmount), remaining: Math.max(0, x.remaining - Number(payAmount)), status: x.remaining - Number(payAmount) <= 0 ? 'PAID' : 'PARTIAL' } : x));
                }
                setMsg("To'lov qabul qilindi!");
                payDialogRef.current?.close();
              } catch (ex) {
                setErr(ex instanceof Error ? ex.message : 'Xato');
              }
            }}
          >
            <div className="field-hint">{selectedInv.studentName} · Qarz: {fmtUzs(selectedInv.remaining)}</div>
            <input className="text-input" type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required />
            <select className="select-input" value={payMethod} onChange={(e) => setPayMethod(e.target.value)}>
              <option value="PAYME">Payme</option>
              <option value="CLICK">Click</option>
              <option value="UZUM">Uzum Bank</option>
              <option value="CASH">Naqd (Cash)</option>
              <option value="BANK_TRANSFER">Bank o&apos;tkazma</option>
            </select>
            <button type="submit" className="btn-primary">Tasdiqlash</button>
          </form>
        )}
      </dialog>
    </section>
  );
}
