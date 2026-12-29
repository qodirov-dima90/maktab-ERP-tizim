'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api, downloadCsvFile } from '@/lib/api';

export function HrTab({ isLive }: { isLive: boolean }) {
  const [sub, setSub] = useState<'staff' | 'leaves' | 'payroll'>('staff');
  const [payrollFund, setPayrollFund] = useState(31500000);
  const [staff, setStaff] = useState([
    { id: 'st1', fullName: 'Karimov Anvar', position: 'Direktor', department: "Ma'muriyat", baseSalary: 15000000, timesheet: { daysPresent: 21, workedHours: 172.2, lateCount: 1, lateMinutes: 12, absentDays: 1 } },
    { id: 'st2', fullName: 'Alieva Dilnoza', position: "Matematika o'qituvchisi", department: 'Aniq fanlar', baseSalary: 8500000, timesheet: { daysPresent: 22, workedHours: 180.4, lateCount: 0, lateMinutes: 0, absentDays: 0 } },
    { id: 'st3', fullName: 'Rahimov Jasur', position: "Ingliz tili o'qituvchisi", department: 'Xorijiy tillar', baseSalary: 8000000, timesheet: { daysPresent: 20, workedHours: 164.0, lateCount: 2, lateMinutes: 25, absentDays: 2 } },
  ]);
  const [leaves, setLeaves] = useState([
    { id: 'l1', staffName: 'Rahimov Jasur', position: "Ingliz tili o'qituvchisi", startDate: '2027-01-12', endDate: '2027-01-15', reason: 'Oilaviy sabab', status: 'PENDING' },
  ]);
  const [payrollMonth, setPayrollMonth] = useState('2026-12');
  const [sheets, setSheets] = useState<Array<{ id: string; month: string; status: string; totalAmount: number; items: Array<{ fullName: string; position: string; baseSalary: number; bonus: number; netSalary: number }> }>>([]);
  const [msg, setMsg] = useState('');

  const load = async () => {
    if (!isLive) return;
    try {
      const [s, l, p] = await Promise.all([api.hr.staff(), api.hr.leaves(), api.hr.payroll()]);
      setPayrollFund(s.payrollFund);
      setStaff(s.staff.map((x) => ({ ...x, position: x.position ?? 'Xodim', department: x.department ?? '' })));
      setLeaves(l.map((lv) => ({ ...lv, position: lv.position ?? '', reason: lv.reason ?? '' })));
      setSheets(p);
    } catch {
      // keep fallback
    }
  };

  useEffect(() => {
    void load();
  }, [isLive]);

  return (
    <section className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div>
          <h2 style={{ fontSize: '1.15rem' }}>Kadrlar (HR) va Ish Haqi</h2>
          <p className="field-hint">Oylik ish haqi fondi: <strong>{payrollFund.toLocaleString('uz-UZ')} so&apos;m</strong></p>
        </div>
        <div className="sub-tabs" style={{ marginBottom: 0 }}>
          <button type="button" className={`btn-secondary ${sub === 'staff' ? 'active' : ''}`} onClick={() => setSub('staff')}>Tabel & Xodimlar</button>
          <button type="button" className={`btn-secondary ${sub === 'leaves' ? 'active' : ''}`} onClick={() => setSub('leaves')}>Ta&apos;tillar ({leaves.filter((x) => x.status === 'PENDING').length})</button>
          <button type="button" className={`btn-secondary ${sub === 'payroll' ? 'active' : ''}`} onClick={() => setSub('payroll')}>Ish haqi vedomosti</button>
        </div>
      </div>

      {msg && <div className="alert-box alert-success" style={{ marginBottom: 12 }}>{msg}</div>}

      {sub === 'staff' && (
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Ish tabeli">
          <table className="grade-table">
            <thead>
              <tr><th>Xodim</th><th>Lavozim</th><th>Ishlagan kun</th><th>Soat</th><th>Kechikish</th><th>Maosh</th></tr>
            </thead>
            <tbody>
              {staff.map((st) => (
                <tr key={st.id}>
                  <th>{st.fullName}</th>
                  <td>{st.position}</td>
                  <td>{st.timesheet.daysPresent}</td>
                  <td>{st.timesheet.workedHours}</td>
                  <td>{st.timesheet.lateCount} ({st.timesheet.lateMinutes} daq)</td>
                  <td>{st.baseSalary.toLocaleString('uz-UZ')} so&apos;m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {sub === 'leaves' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {leaves.map((lv) => (
            <div key={lv.id} className="lesson-pill" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div>
                <strong>{lv.staffName}</strong> · <span className="badge badge-blue">{lv.status}</span>
                <div className="field-hint">{lv.startDate.slice(0, 10)} — {lv.endDate.slice(0, 10)} · {lv.reason}</div>
              </div>
              {lv.status === 'PENDING' && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn-primary" style={{ padding: '5px 12px' }} onClick={async () => { if (isLive) await api.hr.updateLeaveStatus(lv.id, 'APPROVED'); setLeaves((prev) => prev.map((x) => x.id === lv.id ? { ...x, status: 'APPROVED' } : x)); }}>Tasdiqlash</button>
                  <button type="button" className="btn-secondary" style={{ padding: '5px 12px' }} onClick={async () => { if (isLive) await api.hr.updateLeaveStatus(lv.id, 'REJECTED'); setLeaves((prev) => prev.map((x) => x.id === lv.id ? { ...x, status: 'REJECTED' } : x)); }}>Rad etish</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {sub === 'payroll' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input className="text-input" style={{ maxWidth: 160 }} value={payrollMonth} onChange={(e) => setPayrollMonth(e.target.value)} />
            <button
              type="button"
              className="btn-primary"
              onClick={async () => {
                if (isLive) {
                  await api.hr.generatePayroll(payrollMonth);
                  await load();
                  setMsg(`${payrollMonth} oyi vedomosti tuzildi!`);
                } else {
                  setSheets([{ id: 'p1', month: payrollMonth, status: 'DRAFT', totalAmount: payrollFund, items: staff.map((s) => ({ fullName: s.fullName, position: s.position, baseSalary: s.baseSalary, bonus: Math.round(s.baseSalary * 0.05), netSalary: Math.round(s.baseSalary * 1.05) })) }]);
                  setMsg(`Demo: ${payrollMonth} vedomosti tayyor.`);
                }
              }}
            >
              + Oy vedomostini tuzish
            </button>
          </div>

          {sheets.map((sh) => (
            <div key={sh.id} className="lesson-pill" style={{ gap: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{sh.month} — Jami: {sh.totalAmount.toLocaleString('uz-UZ')} so&apos;m</strong>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  onClick={() => downloadCsvFile(`vedomost-${sh.month}.csv`, ['Xodim', 'Lavozim', 'Asosiy maosh', 'Bonus', 'Jami'], sh.items.map((i) => [i.fullName, i.position, i.baseSalary, i.bonus, i.netSalary]))}
                >
                  <Download size={14} /> CSV
                </button>
              </div>
              {sh.items.map((i) => (
                <div key={i.fullName} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                  <span>{i.fullName} ({i.position})</span>
                  <strong>{i.netSalary.toLocaleString('uz-UZ')} so&apos;m</strong>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
