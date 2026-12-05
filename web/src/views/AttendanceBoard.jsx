import React, { useMemo, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Input, Select, Loading, Empty, Tabs, Modal, fmtTime, fmtDate, hrs } from '../ui.jsx';
import { MonthCalendar } from './Attendance.jsx';

const mapLink = (lat, lng) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;

export default function AttendanceBoard() {
  const { me } = useApp(); const [tab, setTab] = useState('day');
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Attendance board</h1>
    <Tabs value={tab} onChange={setTab} tabs={[['day', 'Daily view'], ['reg', 'Corrections']]} />
    {tab === 'day' && <Daily today={me.today} />}
    {tab === 'reg' && <Requests kind="regularizations" />}
  </div>;
}

function Daily({ today }) {
  const [date, setDate] = useState(today); const [filter, setFilter] = useState(''); const [who, setWho] = useState(null);
  const { data } = useApi('/attendance/daily', { date });
  const counts = useMemo(() => { const c = {}; for (const r of data?.rows || []) { c[r.status] = (c[r.status] || 0) + 1; if (r.attendance?.mode) c['m_' + r.attendance.mode] = (c['m_' + r.attendance.mode] || 0) + 1; } return c; }, [data]);
  const rows = (data?.rows || []).filter((r) => !filter || r.status === filter);
  return <>
    <div className="row"><Input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} style={{ maxWidth: 180 }} />
      <Select placeholder="Everyone" value={filter} onChange={(e) => setFilter(e.target.value)} options={[['wfh', 'Checked in'], ['leave', 'Leave'], ['not_in', 'Not in yet'], ['absent', 'Absent']].map(([value, label]) => ({ value, label: `${label} (${counts[value] || 0})` }))} style={{ maxWidth: 200 }} />
      <span className="sp" />{data && !data.working_day && <span className="badge b-warn">Holiday or weekly off</span>}</div>
    <div className="grid g4">{[...(counts.m_office || counts.m_field ? [['m_office', 'In the office'], ['m_wfh', 'Working from home'], ['m_field', 'On field']] : [['wfh', 'Working from home']]), ['leave', 'On leave'], [date < today ? 'absent' : 'not_in', date < today ? 'Absent' : 'Not in yet']].map(([k, l]) => <Card key={k}><div className="stat"><b>{counts[k] || 0}</b><span>{l}</span></div></Card>)}</div>
    <Card flush>{!data ? <Loading /> : rows.length === 0 ? <Empty>No one here</Empty> : <div className="scroll"><table className="t stack"><thead><tr><th>Employee</th><th>Status</th><th>In</th><th>Out</th><th>Worked</th><th>Location</th></tr></thead><tbody>
      {rows.map((r) => { const a = r.attendance; return <tr key={r.employee.id}>
        <td><button className="btn ghost sm" style={{ padding: 0, fontWeight: 600 }} onClick={() => setWho(r.employee)}>{r.employee.full_name}</button><div className="small muted">{r.employee.department_name}</div></td>
        <td><Badge s={r.status === 'wfh' && a?.mode ? a.mode : r.status} />{r.leave ? ` ${r.leave.code}` : ''}{a?.flags?.late_minutes ? <div className="small" style={{ color: 'var(--warn)' }}>Late {a.flags.late_minutes} min</div> : null}</td>
        <td>{fmtTime(a?.check_in)}</td><td>{fmtTime(a?.check_out)}</td><td>{a?.worked_minutes != null ? hrs(a.worked_minutes) : ''}</td>
        <td className="small">{a?.in_lat != null ? <a href={mapLink(a.in_lat, a.in_lng)} target="_blank" rel="noopener noreferrer">View on map</a> : a ? <span className="muted">{a.source === 'regularized' ? 'Corrected' : 'No location'}</span> : ''}</td>
      </tr>; })}
    </tbody></table></div>}</Card>
    {who && <Modal wide title={who.full_name} onClose={() => setWho(null)}><MonthCalendar employeeId={who.id} today={today} /></Modal>}
  </>;
}

function Requests({ kind }) {
  const [status, setStatus] = useState('pending'); const { data, reload } = useApi(`/${kind}`, { scope: 'all', status }); const [run] = useAction(); const { refresh } = useApp();
  const decide = async (r, approve) => { if (await run(() => api.post(`/${kind}/${r.id}/decision`, { approve }), approve ? 'Approved' : 'Declined')) { reload(); refresh(); } };
  return <>
    <Select placeholder="All" value={status} onChange={(e) => setStatus(e.target.value)} options={['pending', 'approved', 'rejected', 'cancelled'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} style={{ maxWidth: 200 }} />
    <Card flush>{!data ? <Loading /> : data.length === 0 ? <Empty>No requests</Empty> : data.map((r) => <div key={r.id} className="list-item" style={{ padding: '12px 18px' }}>
      <div style={{ flex: 1 }}><b>{r.employee.full_name}</b> <Badge s={r.status} /><div className="small">{`${fmtDate(r.date)}: ${r.check_in}${r.check_out ? ' to ' + r.check_out : ''}`}</div>{r.reason && <div className="small muted">{r.reason}</div>}{r.approver_name && <div className="small muted">By {r.approver_name}</div>}</div>
      {r.status === 'pending' && <><Btn size="sm" onClick={() => decide(r, false)}>Decline</Btn><Btn size="sm" kind="primary" onClick={() => decide(r, true)}>Approve</Btn></>}
    </div>)}</Card>
  </>;
}
