import React, { useState } from 'react';
import { download } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Field, Input, useAction, useApi, Loading, inr, monthLabel } from '../ui.jsx';

export default function Reports() {
  const { me } = useApp(); const [month, setMonth] = useState(me.today.slice(0, 7)); const [run, busy] = useAction();
  const runs = useApi('/payroll/runs');
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Reports</h1>
    <div className="grid g2">
      <Card title="Monthly attendance">
        <p className="small muted" style={{ marginTop: 0 }}>Days worked from home, half days, leave, absent and loss of pay days for every employee. Opens in Excel or Google Sheets.</p>
        <div className="row"><Field label="Month"><Input type="month" value={month} max={me.today.slice(0, 7)} onChange={(e) => setMonth(e.target.value)} /></Field><span className="sp" />
          <Btn kind="primary" icon="download" disabled={busy || !month} onClick={() => run(() => download('/reports/attendance.csv', { month }), 'Report saved')}>Download CSV</Btn></div>
      </Card>
      <Card title="Employee master">
        <p className="small muted" style={{ marginTop: 0 }}>Everyone with department, role, manager, joining date, status and CTC.</p>
        <Btn kind="primary" icon="download" disabled={busy} onClick={() => run(() => download('/reports/employees.csv'), 'Report saved')}>Download CSV</Btn>
      </Card>
    </div>
    <Card title="Payroll registers and bank files">
      {!runs.data ? <Loading /> : runs.data.length === 0 ? <div className="muted">No payroll runs yet</div> : runs.data.map((r) => <div key={r.id} className="list-item">
        <div style={{ flex: 1 }}><b>{monthLabel(r.month)}</b><div className="small muted">{r.totals?.employees || 0} employees · Net {inr(r.totals?.net)} · {r.status === 'finalized' ? 'Finalised' : 'Draft'}</div></div>
        <Btn size="sm" icon="download" onClick={() => run(() => download(`/payroll/runs/${r.id}/register.csv`), 'Register saved')}>Register</Btn>
        <Btn size="sm" icon="download" onClick={() => run(() => download(`/payroll/runs/${r.id}/bank.csv`), 'Bank file saved')}>Bank file</Btn>
      </div>)}
    </Card>
  </div>;
}
