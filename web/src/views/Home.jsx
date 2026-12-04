import React from 'react';
import { useApp } from '../App.jsx';
import { Card, useApi, Loading, Badge, inr, fmtDate, fmtTime, monthLabel, Btn, Avatar, dateRange } from '../ui.jsx';
import CheckInCard from './CheckIn.jsx';

const greet = () => { const h = Number(new Date().toLocaleString('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

export default function Home() {
  const { me, go, approvals, isHR } = useApp();
  const { data, reload } = useApi('/dashboard');
  return <div className="stack" style={{ gap: 16 }}>
    <div><h1>{greet()}{me.employee ? `, ${me.employee.first_name}` : ''}</h1><div className="muted">{me.company.name}</div></div>
    {me.employee && <CheckInCard onChange={reload} />}
    {!data ? <Loading /> : <>
      {approvals > 0 && <Card><div className="row"><b>{approvals} request{approvals === 1 ? '' : 's'} waiting for your approval</b><span className="sp" /><Btn kind="primary" size="sm" onClick={() => go('approvals')}>Review</Btn></div></Card>}
      {data.reporters && <Reporters r={data.reporters} />}
      {data.me && <div className="grid g2">
        <Card title="Leave balance" actions={<Btn size="sm" onClick={() => go('leave')}>Apply leave</Btn>}>
          <div className="grid g3">{data.me.balances.filter((b) => b.entitled > 0 || b.used > 0).slice(0, 6).map((b) => <div className="stat" key={b.code}><b>{b.available}</b><span>{b.name}</span></div>)}</div>
          {data.me.upcoming_leave.length > 0 && <div style={{ marginTop: 14 }}>{data.me.upcoming_leave.map((l) => <div key={l.id} className="row small"><span>{dateRange(l.from_date, l.to_date)} ({l.days} day{l.days === 1 ? '' : 's'})</span><span className="sp" /><Badge s={l.status} /></div>)}</div>}
        </Card>
        <Card title="Latest payslip" actions={<Btn size="sm" onClick={() => go('payslips')}>All payslips</Btn>}>
          {data.me.last_payslip ? <div className="stack"><div className="stat"><b>{inr(data.me.last_payslip.net_pay)}</b><span>Net pay for {monthLabel(data.me.last_payslip.month)}</span></div><div className="small muted">Gross {inr(data.me.last_payslip.gross)} · Deductions {inr(data.me.last_payslip.total_deductions)}</div></div> : <div className="muted">No payslips yet</div>}
        </Card>
      </div>}
      {data.team && <Card title={isHR ? "Today across the company" : "Your team today"} actions={<Btn size="sm" onClick={() => go(isHR ? 'board' : 'team')}>Details</Btn>}>
        <div className="grid g4">
          <div className="stat"><b>{data.team.counts.total}</b><span>People</span></div>
          <div className="stat"><b style={{ color: 'var(--wfh)' }}>{data.team.counts.wfh || 0}</b><span>Checked in from home</span></div>
          <div className="stat"><b>{data.team.counts.leave}</b><span>On leave</span></div>
          <div className="stat"><b style={{ color: data.team.counts.not_in ? 'var(--warn)' : undefined }}>{data.team.counts.not_in}</b><span>{data.team.working_day ? 'Not checked in' : 'Holiday or weekly off'}</span></div>
        </div>
        {data.team.not_in.length > 0 && <div className="small muted" style={{ marginTop: 10 }}>Not in yet: {data.team.not_in.join(', ')}</div>}
      </Card>}
      {data.hr && <div className="grid g2">
        <Card title="People">
          <div className="grid g3">{[['active', 'Active'], ['probation', 'On probation'], ['notice', 'Serving notice']].map(([k, l]) => <div key={k} className="stat"><b>{data.hr.headcount[k]}</b><span>{l}</span></div>)}</div>
          <div style={{ marginTop: 14 }} className="stack">{data.hr.by_department.map(([d, n]) => { const max = Math.max(...data.hr.by_department.map((x) => x[1])); return <div key={d}><div className="row small"><span>{d}</span><span className="sp" /><b>{n}</b></div><div className="bar"><i style={{ width: `${(n / max) * 100}%` }} /></div></div>; })}</div>
        </Card>
        <Card title="Needs attention">
          <div className="stack small">
            {data.hr.probation_due.map((e) => <div key={e.id} className="row"><Avatar name={e.full_name} /><span><b>{e.full_name}</b><br /><span className="muted">Probation ends {fmtDate(e.probation_end)}</span></span><span className="sp" /><Btn size="sm" onClick={() => go('employees', { id: e.id })}>Review</Btn></div>)}
            {data.hr.onboarding_open > 0 && <div className="row"><span>{data.hr.onboarding_open} employee{data.hr.onboarding_open === 1 ? '' : 's'} with open onboarding tasks</span><span className="sp" /><Btn size="sm" onClick={() => go('onboarding')}>Open</Btn></div>}
            {data.hr.candidates > 0 && <div className="row"><span>{data.hr.candidates} candidate{data.hr.candidates === 1 ? '' : 's'} in the offer pipeline</span><span className="sp" /><Btn size="sm" onClick={() => go('onboarding')}>Open</Btn></div>}
            {data.hr.open_exits > 0 && <div className="row"><span>{data.hr.open_exits} exit{data.hr.open_exits === 1 ? '' : 's'} in progress</span><span className="sp" /><Btn size="sm" onClick={() => go('exits')}>Open</Btn></div>}
            <div className="row"><span>Last payroll: {data.hr.last_run ? `${monthLabel(data.hr.last_run.month)} (${data.hr.last_run.status === 'finalized' ? 'finalised' : 'draft'})` : 'none yet'}</span><span className="sp" /><Btn size="sm" onClick={() => go('payroll')}>Payroll</Btn></div>
          </div>
        </Card>
        {(data.hr.birthdays.length > 0 || data.hr.anniversaries.length > 0) && <Card title="Celebrations this month">
          {data.hr.birthdays.map((b) => <div key={b.id} className="list-item"><Avatar name={b.full_name} /><span>{b.full_name}</span><span className="sp" /><span className="muted small">Birthday on the {Number(b.day)}</span></div>)}
          {data.hr.anniversaries.map((b) => <div key={b.id + 'a'} className="list-item"><Avatar name={b.full_name} /><span>{b.full_name}</span><span className="sp" /><span className="muted small">{b.years} year{b.years === 1 ? '' : 's'} on the {Number(b.day)}</span></div>)}
        </Card>}
      </div>}
      {data.holidays.length > 0 && <Card title="Upcoming holidays">{data.holidays.map((h) => <div key={h.id} className="list-item"><b style={{ minWidth: 110 }}>{fmtDate(h.date)}</b><span>{h.name}</span></div>)}</Card>}
    </>}
  </div>;
}

function Person({ p, children }) {
  return <div className="list-item" style={{ padding: '8px 0' }}><Avatar name={p.full_name} photo={p.photo} /><span style={{ flex: 1 }}><b>{p.full_name}</b><br /><span className="small muted">{p.designation_name}</span></span><span className="small right">{children}</span></div>;
}

export function Reporters({ r }) {
  const notIn = r.not_checked_in; const inn = r.checked_in;
  return <Card title="Your reporters today">
    {!r.working_day && <div className="small muted" style={{ marginBottom: 10 }}>Today is a holiday or weekly off, so nobody is expected to check in.</div>}
    <div className="grid g2 reporters">
      <div>
        <div className="row" style={{ marginBottom: 6 }}><b>Checked in</b><Badge s="wfh">{inn.length}</Badge></div>
        {inn.length === 0 ? <div className="small muted">Nobody has checked in yet</div> : inn.map((p) => <Person key={p.id} p={p}>
          {fmtTime(p.check_in)}{p.check_out ? ` to ${fmtTime(p.check_out)}` : ''}{p.late_minutes > 0 && <div style={{ color: 'var(--warn)' }}>Late {p.late_minutes} min</div>}
        </Person>)}
      </div>
      <div>
        <div className="row" style={{ marginBottom: 6 }}><b>Not checked in</b><Badge s={r.working_day && notIn.length ? 'not_in' : 'cancelled'}>{notIn.length}</Badge></div>
        {notIn.length === 0 ? <div className="small muted">Everyone is in</div> : notIn.map((p) => <Person key={p.id} p={p}>
          {p.half_leave ? `Half day ${p.half_leave}` : r.working_day ? <span style={{ color: 'var(--warn)' }}>Not in yet</span> : ''}
        </Person>)}
      </div>
    </div>
    {r.on_leave.length > 0 && <div className="small muted" style={{ marginTop: 10 }}>On leave today: {r.on_leave.map((p) => `${p.full_name} (${p.leave_code})`).join(', ')}</div>}
  </Card>;
}
