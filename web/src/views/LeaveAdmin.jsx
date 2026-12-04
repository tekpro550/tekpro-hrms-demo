import React, { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Field, Input, Select, Loading, Empty, Tabs, Modal, Confirm, fmtDate, dateRange } from '../ui.jsx';
import { ApplyLeave, TeamCalendar } from './Leave.jsx';

export default function LeaveAdmin() {
  const { me } = useApp(); const [tab, setTab] = useState('requests');
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Leave admin</h1>
    <Tabs value={tab} onChange={setTab} tabs={[['requests', 'All requests'], ['calendar', 'Calendar'], ['holidays', 'Holidays'], ['year', 'Year end']]} />
    {tab === 'requests' && <AllRequests today={me.today} />}
    {tab === 'calendar' && <TeamCalendar today={me.today} />}
    {tab === 'holidays' && <HolidayAdmin />}
    {tab === 'year' && <YearEnd today={me.today} />}
  </div>;
}

function AllRequests({ today }) {
  const { meta, refresh } = useApp(); const [status, setStatus] = useState('pending'); const [emp, setEmp] = useState(''); const [rec, setRec] = useState(false);
  const { data, reload } = useApi('/leave/requests', { scope: 'all', status }); const [run] = useAction();
  const act = async (fn, msg) => { if (await run(fn, msg)) { reload(); refresh(); } };
  return <>
    <div className="row"><Select placeholder="Any status" value={status} onChange={(e) => setStatus(e.target.value)} options={['pending', 'approved', 'rejected', 'cancelled'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} style={{ maxWidth: 180 }} />
      <span className="sp" /><Select placeholder="Record leave for…" value={emp} onChange={(e) => { setEmp(e.target.value); if (e.target.value) setRec(true); }} options={meta.employees.map((e) => ({ value: e.id, label: e.full_name }))} style={{ maxWidth: 240 }} /></div>
    <Card flush>{!data ? <Loading /> : data.length === 0 ? <Empty>No requests</Empty> : <div className="scroll"><table className="t stack"><thead><tr><th>Employee</th><th>Leave</th><th>Dates</th><th>Days</th><th>Status</th><th /></tr></thead><tbody>
      {data.map((r) => <tr key={r.id}><td><b>{r.employee.full_name}</b><div className="small muted">{r.reason}</div></td><td><b style={{ color: r.type?.color }}>{r.type?.code}</b> {r.type?.name}</td><td className="nowrap">{dateRange(r.from_date, r.to_date)}</td><td>{r.days}</td><td><Badge s={r.status} /></td>
        <td className="right nowrap">{r.status === 'pending' && <><Btn size="sm" onClick={() => act(() => api.post(`/leave/requests/${r.id}/decision`, { approve: false, comment: 'Declined by HR' }), 'Declined')}>Decline</Btn><Btn size="sm" kind="primary" onClick={() => act(() => api.post(`/leave/requests/${r.id}/decision`, { approve: true }), 'Approved')}>Approve</Btn></>}
          {r.status === 'approved' && <Btn size="sm" kind="ghost" onClick={() => act(() => api.post(`/leave/requests/${r.id}/cancel`), 'Cancelled')}>Cancel</Btn>}</td></tr>)}
    </tbody></table></div>}</Card>
    {rec && emp && <ApplyLeave employeeId={emp} today={today} onClose={() => { setRec(false); setEmp(''); }} onDone={() => { setRec(false); setEmp(''); reload(); }} />}
  </>;
}

function HolidayAdmin() {
  const { reloadMeta } = useApp(); const { data, reload } = useApi('/holidays'); const [f, setF] = useState({ date: '', name: '', optional: false }); const [run, busy] = useAction();
  const again = () => { reload(); reloadMeta(); };
  return <Card title="Holiday list">
    <div className="row" style={{ marginBottom: 12 }}><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} style={{ maxWidth: 170 }} /><Input placeholder="Holiday name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} style={{ flex: 1, minWidth: 160 }} />
      <label className="row small"><input type="checkbox" checked={f.optional} onChange={(e) => setF({ ...f, optional: e.target.checked })} /> Optional</label>
      <Btn icon="plus" disabled={busy || !f.date || !f.name} onClick={async () => { if (await run(() => api.post('/holidays', f), 'Holiday added')) { setF({ date: '', name: '', optional: false }); again(); } }}>Add</Btn></div>
    <div className="small muted" style={{ marginBottom: 8 }}>Optional holidays do not stop attendance or leave from counting. Check your state's notified list each year.</div>
    {!data ? <Loading /> : data.length === 0 ? <Empty>No holidays</Empty> : data.map((h) => <div key={h.id} className="list-item"><b style={{ minWidth: 120 }}>{fmtDate(h.date)}</b><span style={{ flex: 1 }}>{h.name}</span>{h.optional && <Badge>Optional</Badge>}<Btn size="sm" kind="ghost" icon="x" aria-label="Remove" onClick={async () => { if (await run(() => api.del(`/holidays/${h.id}`))) again(); }} /></div>)}
  </Card>;
}

function YearEnd({ today }) {
  const [year, setYear] = useState(Number(today.slice(0, 4)) - 1); const [ask, setAsk] = useState(false); const [res, setRes] = useState(null);
  return <Card title="Carry forward unused leave">
    <p style={{ marginTop: 0 }}>Moves unused balances of leave types that allow carry forward (Earned leave by default, up to its limit) into the next year. Running it twice for the same year does nothing extra.</p>
    <div className="row"><Field label="From year"><Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} style={{ maxWidth: 120 }} /></Field><span className="sp" /><Btn kind="primary" onClick={() => setAsk(true)}>Carry forward to {year + 1}</Btn></div>
    {res && <div className="note" style={{ marginTop: 10 }}>{res.carried} balances carried into {year + 1}.</div>}
    {ask && <Confirm title={`Carry forward ${year} balances`} text={`This adds the unused ${year} balances to ${year + 1} for every current employee.`} okLabel="Carry forward" onClose={() => setAsk(false)} onOk={async () => { const r = await api.post('/leave/carry-forward', { from_year: year }); setRes(r); return r; }} />}
  </Card>;
}
