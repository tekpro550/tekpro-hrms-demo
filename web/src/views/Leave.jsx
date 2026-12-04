import React, { useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Modal, Field, Input, Select, Text, Loading, Empty, fmtDate, dateRange, monthLabel, addMonth, Tabs, ErrorBox } from '../ui.jsx';

export function ApplyLeave({ onClose, onDone, employeeId, today }) {
  const bal = useApi('/leave/balances', employeeId ? { employee_id: employeeId } : {});
  const [f, setF] = useState({ leave_type_id: '', from_date: today, to_date: today, half_day: 'none', reason: '' }); const [run, busy] = useAction();
  const b = bal.data?.find((x) => x.leave_type_id === f.leave_type_id);
  return <Modal title="Apply for leave" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !f.leave_type_id} onClick={async () => { if (await run(() => api.post('/leave/requests', { ...f, employee_id: employeeId }), employeeId ? 'Leave recorded' : 'Leave request sent')) onDone(); }}>{employeeId ? 'Record leave' : 'Apply'}</Btn></>}>
    {!bal.data ? <Loading /> : <div className="form">
      <Field label="Leave type" full><Select value={f.leave_type_id} onChange={(e) => setF({ ...f, leave_type_id: e.target.value, half_day: 'none' })} options={bal.data.map((x) => ({ value: x.leave_type_id, label: `${x.name}${x.unlimited ? '' : ` (${x.available - x.pending} available)`}` }))} /></Field>
      <Field label="From"><Input type="date" value={f.from_date} onChange={(e) => setF({ ...f, from_date: e.target.value, to_date: e.target.value > f.to_date || f.half_day !== 'none' ? e.target.value : f.to_date })} /></Field>
      <Field label="To"><Input type="date" min={f.from_date} disabled={f.half_day !== 'none'} value={f.to_date} onChange={(e) => setF({ ...f, to_date: e.target.value })} /></Field>
      {b?.allow_half_day && <Field label="Half day" full><Select placeholder={false} value={f.half_day} onChange={(e) => setF({ ...f, half_day: e.target.value, to_date: e.target.value !== 'none' ? f.from_date : f.to_date })} options={[{ value: 'none', label: 'Full day' }, { value: 'first', label: 'First half' }, { value: 'second', label: 'Second half' }]} /></Field>}
      <Field label="Reason" full><Text rows={3} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      <div className="full small muted">Weekly offs and holidays inside the dates are not counted.</div>
    </div>}
  </Modal>;
}

export function TeamCalendar({ today }) {
  const [month, setMonth] = useState(today.slice(0, 7)); const { data } = useApi('/leave/calendar', { month });
  const byDay = useMemo(() => { const m = {}; if (data) for (const it of data.items) { for (let d = it.from; d <= it.to; d = new Date(new Date(d + 'T00:00:00Z').getTime() + 864e5).toISOString().slice(0, 10)) if (d.startsWith(month)) (m[d] ||= []).push(it); } return m; }, [data, month]);
  return <Card title={`Who is away: ${monthLabel(month)}`} actions={<div className="row"><Btn size="sm" onClick={() => setMonth(addMonth(month, -1))}>Previous</Btn><Btn size="sm" onClick={() => setMonth(addMonth(month, 1))}>Next</Btn></div>}>
    {!data ? <Loading /> : Object.keys(byDay).length === 0 && data.holidays.length === 0 ? <Empty>Nobody is away this month</Empty> :
      <div className="stack small">{[...new Set([...Object.keys(byDay), ...data.holidays.map((h) => h.date)])].sort().map((d) => <div key={d} className="row" style={{ alignItems: 'flex-start' }}>
        <b style={{ width: 100 }}>{fmtDate(d)}</b>
        <div className="row" style={{ flex: 1, gap: 6 }}>{data.holidays.filter((h) => h.date === d).map((h) => <span key={h.id} className="badge b-warn">{h.name}</span>)}{(byDay[d] || []).map((it, i) => <span key={i} className="badge b-info">{it.name} · {it.code}{it.half && it.half !== 'none' ? ' ½' : ''}</span>)}</div>
      </div>)}</div>}
  </Card>;
}

export default function Leave() {
  const { me, refresh } = useApp(); const [apply, setApply] = useState(false); const [k, setK] = useState(0); const [tab, setTab] = useState('mine');
  const bal = useApi('/leave/balances', {}, [k]); const reqs = useApi('/leave/requests', { scope: 'mine' }, [k]); const [run] = useAction();
  if (!me.employee) return <Empty>No employee profile is linked to this login.</Empty>;
  return <div className="stack" style={{ gap: 16 }}>
    <div className="row"><h1 style={{ flex: 1 }}>Leave</h1><Btn kind="primary" icon="plus" onClick={() => setApply(true)}>Apply leave</Btn></div>
    {bal.error && <ErrorBox>{bal.error}</ErrorBox>}
    <div className="grid g4">{(bal.data || []).filter((b) => !b.unlimited && (b.entitled > 0 || b.used > 0 || b.adjustment)).map((b) => <div key={b.code} className="card"><div className="stat"><b style={{ color: b.color }}>{b.available}</b><span>{b.name} available</span></div><div className="small muted" style={{ marginTop: 6 }}>{b.entitled + b.adjustment} credited · {b.used} used{b.pending ? ` · ${b.pending} pending` : ''}</div></div>)}</div>
    <Tabs value={tab} onChange={setTab} tabs={[['mine', 'My requests'], ['cal', 'Who is away'], ['hol', 'Holidays']]} />
    {tab === 'mine' && <Card flush>{!reqs.data ? <Loading /> : reqs.data.length === 0 ? <Empty>No leave requests yet</Empty> : <div className="scroll"><table className="t stack"><thead><tr><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th /></tr></thead><tbody>
      {reqs.data.map((r) => <tr key={r.id}><td><b style={{ color: r.type?.color }}>{r.type?.code}</b> {r.type?.name}</td><td className="nowrap">{dateRange(r.from_date, r.to_date)}{r.half_day !== 'none' ? ` (${r.half_day} half)` : ''}</td><td>{r.days}</td><td>{r.reason}{r.comment && <div className="small muted">Reply: {r.comment}</div>}</td><td><Badge s={r.status} /></td>
        <td className="right">{(r.status === 'pending' || (r.status === 'approved' && r.from_date > me.today)) && <Btn size="sm" kind="ghost" onClick={async () => { if (await run(() => api.post(`/leave/requests/${r.id}/cancel`), 'Leave cancelled')) { setK(k + 1); refresh(); } }}>Cancel</Btn>}</td></tr>)}
    </tbody></table></div>}</Card>}
    {tab === 'cal' && <TeamCalendar today={me.today} />}
    {tab === 'hol' && <Holidays />}
    {apply && <ApplyLeave today={me.today} onClose={() => setApply(false)} onDone={() => { setApply(false); setK(k + 1); }} />}
  </div>;
}

function Holidays() {
  const { meta, me } = useApp(); const year = me.today.slice(0, 4);
  const list = meta.holidays.filter((h) => h.date >= me.today.slice(0, 4) + '-01-01');
  return <Card title="Holiday list">{list.length === 0 ? <Empty>No holidays added</Empty> : list.map((h) => <div key={h.id} className="list-item"><b style={{ minWidth: 120 }}>{fmtDate(h.date)}</b><span>{h.name}</span><span className="sp" />{h.date < me.today && <span className="small muted">Past</span>}{h.optional && <Badge>Optional</Badge>}</div>)}<div className="small muted" style={{ marginTop: 8 }}>Showing {year} onwards</div></Card>;
}
