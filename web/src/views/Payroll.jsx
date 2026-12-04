import React, { useState } from 'react';
import { api, download } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Field, Input, Select, Loading, Empty, ErrorBox, Modal, Confirm, inr, monthLabel, addMonth, fmtDate } from '../ui.jsx';
import { PayslipModal } from './Payslips.jsx';

export default function Payroll() {
  const [sel, setSel] = useState(null);
  return sel ? <RunDetail id={sel} onBack={() => setSel(null)} /> : <Runs onOpen={setSel} />;
}

function Runs({ onOpen }) {
  const { me } = useApp(); const { data, error, reload } = useApi('/payroll/runs'); const [add, setAdd] = useState(false);
  const next = data?.length ? addMonth(data[0].month, 1) : me.today.slice(0, 7);
  return <div className="stack" style={{ gap: 16 }}>
    <div className="row"><h1 style={{ flex: 1 }}>Payroll</h1><Btn kind="primary" icon="plus" onClick={() => setAdd(true)}>Run payroll</Btn></div>
    <div className="note">Payroll uses attendance and approved leave for loss of pay, then applies PF, ESI, professional tax and TDS from Settings. Have your accountant confirm the statutory rates before the first real run.</div>
    <ErrorBox>{error}</ErrorBox>
    <Card flush>{!data ? <Loading /> : data.length === 0 ? <Empty>No payroll runs yet</Empty> : data.map((r) => <div key={r.id} className="list-item" style={{ padding: '12px 18px', cursor: 'pointer' }} onClick={() => onOpen(r.id)}>
      <div style={{ flex: 1 }}><b>{monthLabel(r.month)}</b><div className="small muted">{r.totals?.employees || 0} employees · Gross {inr(r.totals?.gross)} · Net {inr(r.totals?.net)}</div></div>
      <Badge s={r.status} /></div>)}</Card>
    {add && <NewRun month={next} onClose={() => setAdd(false)} onDone={(id) => { setAdd(false); reload(); onOpen(id); }} />}
  </div>;
}

function NewRun({ month: m0, onClose, onDone }) {
  const [month, setMonth] = useState(m0); const [run, busy] = useAction();
  return <Modal title="Run payroll" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !month} onClick={async () => { const r = await run(() => api.post('/payroll/runs', { month }), 'Draft payroll calculated'); if (r) onDone(r.id); }}>{busy ? 'Calculating…' : 'Calculate draft'}</Btn></>}>
    <Field label="Month"><Input type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></Field>
    <p className="small muted">A draft is calculated for everyone on the payroll that month. Nothing is final until you finalise it, and employees only see payslips after that.</p>
  </Modal>;
}

function RunDetail({ id, onBack }) {
  const { isAdmin } = useApp(); const { data, error, reload } = useApi(`/payroll/runs/${id}`); const [run, busy] = useAction();
  const [view, setView] = useState(null); const [adj, setAdj] = useState(null); const [ask, setAsk] = useState(null); const [q, setQ] = useState('');
  if (error) return <div className="stack"><Btn icon="back" onClick={onBack}>Payroll</Btn><ErrorBox>{error}</ErrorBox></div>;
  if (!data) return <Loading />;
  const r = data.run, t = r.totals || {}, draft = r.status === 'draft';
  const slips = data.payslips.filter((p) => !q || `${p.employee.full_name} ${p.employee.emp_code}`.toLowerCase().includes(q.toLowerCase()));
  return <div className="stack" style={{ gap: 16 }}>
    <div><Btn size="sm" kind="ghost" icon="back" onClick={onBack}>Payroll</Btn></div>
    <div className="row"><h1 style={{ flex: 1 }}>{monthLabel(r.month)}</h1><Badge s={r.status} /></div>
    <div className="grid g4">
      <Card><div className="stat"><b>{t.employees || 0}</b><span>Employees</span></div></Card>
      <Card><div className="stat"><b>{inr(t.gross)}</b><span>Gross pay</span></div></Card>
      <Card><div className="stat"><b>{inr(t.deductions)}</b><span>Deductions (TDS {inr(t.tds)})</span></div></Card>
      <Card><div className="stat"><b>{inr(t.net)}</b><span>Net to transfer</span></div></Card>
    </div>
    <div className="small muted">Employer PF {inr(t.employer_pf)} · Employer ESI {inr(t.employer_esi)}{r.finalized_at ? ` · Finalised ${fmtDate(r.finalized_at)}` : ''}</div>
    <div className="row">
      {draft && <><Btn disabled={busy} onClick={() => run(async () => { await api.post(`/payroll/runs/${id}/recompute`); reload(); }, 'Recalculated with the latest attendance')}>Recalculate</Btn>
        <Btn kind="primary" onClick={() => setAsk('finalize')}>Finalise and publish payslips</Btn>
        <Btn kind="ghost" onClick={() => setAsk('delete')}>Delete draft</Btn></>}
      {!draft && isAdmin && <Btn onClick={() => setAsk('reopen')}>Reopen</Btn>}
      <span className="sp" />
      <Btn icon="download" onClick={() => run(() => download(`/payroll/runs/${id}/register.csv`), 'Register saved')}>Register</Btn>
      <Btn icon="download" onClick={() => run(() => download(`/payroll/runs/${id}/bank.csv`), 'Bank file saved')}>Bank file</Btn>
    </div>
    <Input placeholder="Search employee" value={q} onChange={(e) => setQ(e.target.value)} />
    <Card flush>{slips.length === 0 ? <Empty>No payslips</Empty> : <div className="scroll"><table className="t stack"><thead><tr><th>Employee</th><th className="right">Paid days</th><th className="right">LOP</th><th className="right">Gross</th><th className="right">Deductions</th><th className="right">Net pay</th><th /></tr></thead><tbody>
      {slips.map((p) => <tr key={p.id}><td><b>{p.employee.full_name}</b><div className="small muted">{p.employee.emp_code}{p.adjustments?.length ? ` · ${p.adjustments.length} adjustment${p.adjustments.length === 1 ? '' : 's'}` : ''}</div></td>
        <td className="right">{p.paid_days}/{p.days_in_month}</td><td className="right">{p.lop_days || ''}</td><td className="right nowrap">{inr(p.gross)}</td><td className="right nowrap">{inr(p.total_deductions)}</td><td className="right nowrap"><b>{inr(p.net_pay)}</b></td>
        <td className="right nowrap"><Btn size="sm" icon="eye" aria-label="View payslip" onClick={() => setView(p.id)} />{draft && <Btn size="sm" kind="ghost" onClick={() => setAdj(p)}>Adjust</Btn>}</td></tr>)}
    </tbody></table></div>}</Card>
    {view && <PayslipModal id={view} onClose={() => setView(null)} />}
    {adj && <Adjust slip={adj} onClose={() => setAdj(null)} onDone={() => { setAdj(null); reload(); }} />}
    {ask === 'finalize' && <Confirm title={`Finalise ${monthLabel(r.month)}`} text={`This locks ${t.employees} payslips with a net total of ${inr(t.net)} and makes them visible to employees. Attendance is recalculated one last time first.`} okLabel="Finalise" onClose={() => setAsk(null)} onOk={async () => { const x = await api.post(`/payroll/runs/${id}/finalize`); reload(); return x; }} />}
    {ask === 'delete' && <Confirm danger title="Delete draft" text="The draft and its payslips are removed. You can run it again later." okLabel="Delete" onClose={() => setAsk(null)} onOk={async () => { const x = await api.del(`/payroll/runs/${id}`); onBack(); return x; }} />}
    {ask === 'reopen' && <Confirm title="Reopen payroll" text="Payslips go back to draft and employees can no longer see them until you finalise again." okLabel="Reopen" onClose={() => setAsk(null)} onOk={async () => { const x = await api.post(`/payroll/runs/${id}/reopen`); reload(); return x; }} />}
  </div>;
}

function Adjust({ slip, onClose, onDone }) {
  const [rows, setRows] = useState(slip.adjustments?.length ? slip.adjustments : [{ label: '', type: 'earning', amount: '' }]); const [run, busy] = useAction();
  const set = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return <Modal title={`Adjustments for ${slip.employee.full_name}`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.put(`/payslips/${slip.id}/adjustments`, { adjustments: rows }), 'Payslip updated')) onDone(); }}>Save</Btn></>}>
    <p className="small muted" style={{ marginTop: 0 }}>One time items for this month only, such as a bonus, reimbursement, arrears or a salary advance recovery. Earnings are added to taxable gross.</p>
    {rows.map((r, i) => <div key={i} className="row" style={{ marginBottom: 8 }}>
      <Input placeholder="Description" value={r.label} onChange={(e) => set(i, 'label', e.target.value)} style={{ flex: 2, minWidth: 150 }} />
      <Select placeholder={false} value={r.type} onChange={(e) => set(i, 'type', e.target.value)} options={[{ value: 'earning', label: 'Earning' }, { value: 'deduction', label: 'Deduction' }]} style={{ maxWidth: 130 }} />
      <Input type="number" min="0" placeholder="₹" value={r.amount} onChange={(e) => set(i, 'amount', e.target.value)} style={{ maxWidth: 120 }} />
      <Btn size="sm" kind="ghost" icon="x" aria-label="Remove" onClick={() => setRows(rows.filter((_, j) => j !== i))} />
    </div>)}
    <Btn size="sm" icon="plus" onClick={() => setRows([...rows, { label: '', type: 'earning', amount: '' }])}>Add line</Btn>
  </Modal>;
}
