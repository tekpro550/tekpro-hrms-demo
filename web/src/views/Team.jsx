import React, { useState } from 'react';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, Loading, Empty, Avatar, fmtTime, Tabs, Modal } from '../ui.jsx';
import { MonthCalendar } from './Attendance.jsx';
import { TeamCalendar } from './Leave.jsx';

export default function Team() {
  const { me, isHR } = useApp(); const mine = (e) => !isHR || e.manager_id === me.employee?.id; const [tab, setTab] = useState('today'); const [who, setWho] = useState(null);
  const day = useApi('/attendance/daily', { date: me.today }); const team = useApi('/employees');
  return <div className="stack" style={{ gap: 16 }}>
    <h1>My team</h1>
    <Tabs value={tab} onChange={setTab} tabs={[['today', 'Today'], ['people', 'People'], ['away', 'Who is away']]} />
    {tab === 'today' && <Card flush>{!day.data ? <Loading /> : day.data.rows.filter((r) => mine(r.employee)).length === 0 ? <Empty>No one reports to you yet</Empty> :
      <div className="scroll"><table className="t stack"><thead><tr><th>Name</th><th>Status</th><th>In</th><th>Out</th><th /></tr></thead><tbody>
        {day.data.rows.filter((r) => mine(r.employee)).map((r) => <tr key={r.employee.id}><td><b>{r.employee.full_name}</b><div className="small muted">{r.employee.designation_name}</div></td>
          <td><Badge s={r.status} />{r.leave ? ` ${r.leave.code}` : ''}{r.attendance?.flags?.late_minutes ? <span className="small muted"> late {r.attendance.flags.late_minutes} min</span> : ''}</td>
          <td>{fmtTime(r.attendance?.check_in)}</td><td>{fmtTime(r.attendance?.check_out)}</td>
          <td className="right"><Btn size="sm" kind="ghost" onClick={() => setWho(r.employee)}>Attendance</Btn></td></tr>)}
      </tbody></table></div>}</Card>}
    {tab === 'people' && <div className="grid g3">{!team.data ? <Loading /> : team.data.filter(mine).map((e) => <Card key={e.id}><div className="row"><Avatar name={e.full_name} photo={e.photo} /><div style={{ flex: 1 }}><b>{e.full_name}</b><div className="small muted">{e.designation_name}</div><div className="small muted">{e.email}</div></div><Badge s={e.status} /></div></Card>)}</div>}
    {tab === 'away' && <TeamCalendar today={me.today} />}
    {who && <Modal wide title={who.full_name} onClose={() => setWho(null)}><MonthCalendar employeeId={who.id} today={me.today} /></Modal>}
  </div>;
}
