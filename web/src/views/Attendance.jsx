import React, { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Modal, Field, Input, Text, Loading, Empty, fmtTime, fmtDate, hrs, monthLabel, addMonth } from '../ui.jsx';
import CheckInCard from './CheckIn.jsx';

const LEG = [['wfh', 'Worked from home'], ['leave', 'Leave'], ['half_day', 'Half day'], ['absent', 'Absent'], ['holiday', 'Holiday']];
const COLORS = { present: 'var(--ok)', wfh: 'var(--wfh)', leave: 'var(--accent)', half_day: 'var(--warn)', absent: 'var(--bad)', holiday: '#e0a43a' };

export function MonthCalendar({ employeeId, today }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const { data } = useApi('/attendance/month', { month, employee_id: employeeId });
  const first = month + '-01'; const pad = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const label = (d) => ({ present: d.mode === 'office' ? 'Office' : d.mode === 'field' ? 'Field' : 'WFH', wfh: d.mode === 'office' ? 'Office' : d.mode === 'field' ? 'Field' : 'WFH', leave: d.leave?.code, half_leave: `½ ${d.leave?.code}`, half_day: 'Half day', absent: 'Absent', holiday: d.label, weekoff: '', na: '', upcoming: '', pending: '' }[d.status]);
  return <Card title={monthLabel(month)} actions={<div className="row"><Btn size="sm" onClick={() => setMonth(addMonth(month, -1))}>Previous</Btn><Btn size="sm" disabled={month >= today.slice(0, 7)} onClick={() => setMonth(addMonth(month, 1))}>Next</Btn></div>}>
    {!data ? <Loading /> : <>
      <div className="cal">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="dow">{d}</div>)}
        {Array.from({ length: pad }).map((_, i) => <div key={'p' + i} />)}
        {data.days.map((d) => <div key={d.date} className={`day d-${d.status}${d.date === today ? ' today' : ''}`} title={d.attendance ? `${fmtTime(d.attendance.check_in)} to ${fmtTime(d.attendance.check_out)}` : ''}>
          <b>{Number(d.date.slice(8))}</b><span>{label(d)}</span>{d.attendance?.check_in && <span className="muted">{fmtTime(d.attendance.check_in)}</span>}{d.missed_checkout && <span style={{ color: 'var(--warn)' }}>No check out</span>}
        </div>)}
      </div>
      <div className="legend" style={{ marginTop: 12 }}>{LEG.map(([k, l]) => <span key={k}><i style={{ background: COLORS[k] }} />{l}</span>)}</div>
      <div className="grid g4" style={{ marginTop: 14 }}>
        <div className="stat"><b>{data.summary.present + data.summary.wfh}</b><span>Days worked from home</span></div>
        <div className="stat"><b>{data.summary.half_day}</b><span>Half days</span></div>
        <div className="stat"><b>{data.summary.leave + data.summary.half_leave / 2}</b><span>Leave days</span></div>
        <div className="stat"><b style={{ color: data.summary.lop ? 'var(--bad)' : undefined }}>{data.summary.lop}</b><span>Loss of pay days</span></div>
      </div>
    </>}
  </Card>;
}

function RegModal({ onClose, onDone, today }) {
  const [f, setF] = useState({ date: today, check_in: '09:30', check_out: '18:30', mode: 'wfh', reason: '' }); const [run, busy] = useAction();
  return <Modal title="Correct attendance" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !f.reason} onClick={async () => { if (await run(() => api.post('/regularizations', f), 'Correction sent for approval')) onDone(); }}>Send request</Btn></>}>
    <div className="form">
      <Field label="Date"><Input type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      <Field label="Check in"><Input type="time" value={f.check_in} onChange={(e) => setF({ ...f, check_in: e.target.value })} /></Field>
      <Field label="Check out"><Input type="time" value={f.check_out} onChange={(e) => setF({ ...f, check_out: e.target.value })} /></Field>
      <Field label="Reason" full><Text rows={3} value={f.reason} placeholder="For example, forgot to check out" onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
    </div>
  </Modal>;
}

export default function Attendance() {
  const { me } = useApp(); const [modal, setModal] = useState(null); const [k, setK] = useState(0);
  const reg = useApi('/regularizations', { scope: 'mine' }, [k]);
  const [run] = useAction();
  const done = () => { setModal(null); setK(k + 1); };
  if (!me.employee) return <Empty>No employee profile is linked to this login.</Empty>;
  const rows = reg.data;
  return <div className="stack" style={{ gap: 16 }}>
    <CheckInCard onChange={() => setK(k + 1)} />
    <MonthCalendar key={k} employeeId={me.employee.id} today={me.today} />
    <Card title="My attendance corrections" actions={<Btn size="sm" onClick={() => setModal('reg')}>Correct attendance</Btn>}>
      {!rows ? <Loading /> : rows.length === 0 ? <Empty>No requests yet</Empty> : <div className="scroll"><table className="t stack"><thead><tr><th>Date</th><th>Details</th><th>Status</th><th /></tr></thead><tbody>
        {rows.slice(0, 30).map((r) => <tr key={r.id}><td className="nowrap">{fmtDate(r.date)}</td><td>{`${r.check_in} to ${r.check_out || '?'} · `}{r.reason}{r.comment && <div className="small muted">Reply: {r.comment}</div>}</td><td><Badge s={r.status} /></td>
          <td className="right">{r.status === 'pending' && <Btn size="sm" kind="ghost" onClick={async () => { if (await run(() => api.post(`/regularizations/${r.id}/cancel`), 'Request cancelled')) setK(k + 1); }}>Cancel</Btn>}</td></tr>)}
      </tbody></table></div>}
    </Card>
    {modal === 'reg' && <RegModal today={me.today} onClose={() => setModal(null)} onDone={done} />}
  </div>;
}
