import React, { useState } from 'react';
import { api, download } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Field, Input, Select, Loading, Empty, ErrorBox, Tabs, Modal, Confirm, fmtDate, inr } from '../ui.jsx';
import { INTERVIEW_QS } from './Profile.jsx';

export default function Exits() {
  const { nav } = useApp(); const [sel, setSel] = useState(nav?.id || null);
  return sel ? <ExitDetail id={sel} onBack={() => setSel(null)} /> : <ExitList onOpen={setSel} />;
}

function ExitList({ onOpen }) {
  const [tab, setTab] = useState('open'); const { data, error } = useApi('/exits');
  const rows = (data || []).filter((x) => (tab === 'open' ? ['submitted', 'approved', 'clearance'].includes(x.status) : !['submitted', 'approved', 'clearance'].includes(x.status)));
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Exits</h1>
    <div className="small muted">Resignations arrive here from employees. To start an exit yourself, open the employee and choose Start exit.</div>
    <Tabs value={tab} onChange={setTab} tabs={[['open', 'In progress'], ['closed', 'Closed']]} />
    <ErrorBox>{error}</ErrorBox>
    <Card flush>{!data ? <Loading /> : rows.length === 0 ? <Empty>No exits here</Empty> : rows.map((x) => { const done = (x.checklist || []).filter((c) => c.done).length; return <div key={x.id} className="list-item" style={{ padding: '12px 18px', cursor: 'pointer' }} onClick={() => onOpen(x.id)}>
      <div style={{ flex: 1 }}><b>{x.employee.full_name}</b> <span className="small muted">{x.employee.designation_name}</span><div className="small">{x.reason} · last day {fmtDate(x.last_working_day)}</div>
        {['approved', 'clearance'].includes(x.status) && <div className="small muted">Clearance {done}/{(x.checklist || []).length}{x.fnf ? ` · settlement ${inr(x.fnf.net_payable)}` : ''}</div>}</div>
      <Badge s={x.status} /></div>; })}</Card>
  </div>;
}

function ExitDetail({ id, onBack }) {
  const { me } = useApp(); const { data: x, error, reload } = useApi(`/exits/${id}`); const [run, busy] = useAction(); const [ask, setAsk] = useState(null); const [fnf, setFnf] = useState(false); const [iv, setIv] = useState(false);
  if (error) return <div className="stack"><Btn icon="back" onClick={onBack}>Exits</Btn><ErrorBox>{error}</ErrorBox></div>;
  if (!x) return <Loading />;
  const live = ['approved', 'clearance'].includes(x.status);
  const tick = async (i, done) => { const checklist = x.checklist.map((c, j) => (j === i ? { ...c, done } : c)); if (await run(() => api.put(`/exits/${x.id}`, { checklist }))) reload(); };
  return <div className="stack" style={{ gap: 16 }}>
    <div><Btn size="sm" kind="ghost" icon="back" onClick={onBack}>Exits</Btn></div>
    <div className="row"><h1 style={{ flex: 1 }}>{x.employee.full_name}</h1><Badge s={x.status} /></div>
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <Card title="Exit details">
        <div className="kvg">
          <div><span>Type</span> {x.reason}{x.initiated_by === 'company' ? ' (by company)' : ''}</div>
          <div><span>Notice given</span> {fmtDate(x.resignation_date)}</div>
          <div><span>Notice period</span> {x.notice_days} days{x.notice_waived ? ', waived' : ''}</div>
          <div><span>Last working day</span> {fmtDate(x.last_working_day)}</div>
          {x.reason_detail && <div><span>Details</span> {x.reason_detail}</div>}
          {x.manager_comment && <div><span>Manager note</span> {x.manager_comment}</div>}
        </div>
        {live && <EditDates x={x} onDone={reload} />}
        {x.status === 'submitted' && <div className="row" style={{ marginTop: 12 }}><Btn onClick={() => setAsk('reject')}>Decline</Btn><Btn kind="primary" onClick={() => setAsk('accept')}>Accept resignation</Btn></div>}
        {x.status !== 'settled' && !['withdrawn', 'rejected'].includes(x.status) && <div style={{ marginTop: 10 }}><Btn size="sm" kind="ghost" onClick={() => setAsk('withdraw')}>Withdraw exit</Btn></div>}
      </Card>
      <Card title="Clearance">{(x.checklist || []).map((c, i) => <label key={i} className="check"><input type="checkbox" checked={c.done} disabled={!live || busy} onChange={(e) => tick(i, e.target.checked)} /><span style={{ flex: 1 }}>{c.title}</span><span className="small muted">{c.owner.toUpperCase() === 'IT' ? 'IT' : c.owner[0].toUpperCase() + c.owner.slice(1)}</span></label>)}</Card>
    </div>
    {(live || x.status === 'settled') && <Card title="Exit interview" actions={live && <Btn size="sm" onClick={() => setIv(true)}>{x.interview ? 'Edit' : 'Record answers'}</Btn>}>
      {!x.interview ? <div className="muted">Not filled yet. The employee can fill it from their profile.</div> : <div className="kvg">{INTERVIEW_QS.map(([k, q]) => x.interview[k] ? <div key={k}><span>{q}</span> {x.interview[k]}</div> : null)}</div>}
    </Card>}
    {(live || x.status === 'settled') && <Card title="Full and final settlement" actions={<div className="row">{live && <Btn size="sm" kind={x.fnf ? '' : 'primary'} onClick={() => setFnf(true)}>{x.fnf ? 'Recalculate' : 'Calculate'}</Btn>}{x.fnf && <Btn size="sm" icon="download" onClick={() => run(() => download(`/exits/${x.id}/fnf.pdf`), 'Statement saved')}>PDF</Btn>}</div>}>
      {!x.fnf ? <div className="muted">Calculate once the last working day is fixed. It includes salary for the last month, leave encashment, gratuity if eligible and notice recovery.</div> : <>
        <div className="scroll"><table className="t"><tbody>
          {x.fnf.lines.map((l, i) => <tr key={i}><td>{l.label}</td><td className="right nowrap" style={{ color: l.type === 'deduction' ? 'var(--bad)' : undefined }}>{l.type === 'deduction' ? '− ' : ''}{inr(l.amount)}</td></tr>)}
          <tr style={{ fontWeight: 700 }}><td>Net payable</td><td className="right nowrap">{inr(x.fnf.net_payable)}</td></tr>
        </tbody></table></div>
        <div className="small muted" style={{ marginTop: 6 }}>Service {x.fnf.service_years} years · calculated {fmtDate(x.fnf.computed_on)}. {x.fnf.note}</div>
      </>}
      {live && x.fnf && <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}><Btn kind="primary" onClick={() => setAsk('complete')}>Complete exit</Btn></div>}
    </Card>}
    {x.status === 'settled' && <div className="note">Exit complete. Relieving and experience letters are under HR letters, and the login is switched off after the last working day.</div>}

    {ask === 'accept' && <Confirm title="Accept resignation" text={`${x.employee.full_name} moves to notice with the last working day ${fmtDate(x.last_working_day)}.`} okLabel="Accept" onClose={() => setAsk(null)} onOk={async () => { const r = await api.post(`/exits/${x.id}/decision`, { approve: true }); reload(); return r; }} />}
    {ask === 'reject' && <Confirm danger title="Decline resignation" text="The employee is told. They stay in their current status." okLabel="Decline" onClose={() => setAsk(null)} onOk={async () => { const r = await api.post(`/exits/${x.id}/decision`, { approve: false, comment: 'Please speak with your manager' }); reload(); return r; }} />}
    {ask === 'withdraw' && <Confirm title="Withdraw exit" text="The employee goes back to their earlier status." okLabel="Withdraw" onClose={() => setAsk(null)} onOk={async () => { const r = await api.post(`/exits/${x.id}/withdraw`); onBack(); return r; }} />}
    {ask === 'complete' && <CompleteExit x={x} today={me.today} onClose={() => setAsk(null)} onDone={() => { setAsk(null); reload(); }} />}
    {fnf && <FnfModal x={x} onClose={() => setFnf(false)} onDone={() => { setFnf(false); reload(); }} />}
    {iv && <HrInterview x={x} onClose={() => setIv(false)} onDone={() => { setIv(false); reload(); }} />}
  </div>;
}

function EditDates({ x, onDone }) {
  const [lwd, setLwd] = useState(x.last_working_day); const [waive, setWaive] = useState(!!x.notice_waived); const [run, busy] = useAction();
  const changed = lwd !== x.last_working_day || waive !== !!x.notice_waived;
  return <div className="row" style={{ marginTop: 12 }}>
    <Field label="Last working day"><Input type="date" value={lwd} onChange={(e) => setLwd(e.target.value)} /></Field>
    <label className="row small"><input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} /> Notice waived</label>
    {changed && <Btn size="sm" kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.put(`/exits/${x.id}`, { last_working_day: lwd, notice_waived: waive }), 'Saved. Recalculate the settlement.')) onDone(); }}>Save</Btn>}
  </div>;
}

function FnfModal({ x, onClose, onDone }) {
  const [rows, setRows] = useState(x.fnf?.extra?.length ? x.fnf.extra : []); const [run, busy] = useAction();
  const set = (i, k, v) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return <Modal title="Calculate settlement" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.post(`/exits/${x.id}/fnf`, { extra: rows }), 'Settlement calculated')) onDone(); }}>Calculate</Btn></>}>
    <p className="small muted" style={{ marginTop: 0 }}>Salary, leave encashment, gratuity and notice recovery are worked out automatically. Add anything else here, such as a bonus, pending reimbursement, loan recovery or unreturned asset.</p>
    {rows.map((r, i) => <div key={i} className="row" style={{ marginBottom: 8 }}>
      <Input placeholder="Description" value={r.label} onChange={(e) => set(i, 'label', e.target.value)} style={{ flex: 2, minWidth: 150 }} />
      <Select placeholder={false} value={r.type} onChange={(e) => set(i, 'type', e.target.value)} options={[{ value: 'earning', label: 'Payable' }, { value: 'deduction', label: 'Recovery' }]} style={{ maxWidth: 130 }} />
      <Input type="number" min="0" placeholder="₹" value={r.amount} onChange={(e) => set(i, 'amount', e.target.value)} style={{ maxWidth: 120 }} />
      <Btn size="sm" kind="ghost" icon="x" aria-label="Remove" onClick={() => setRows(rows.filter((_, j) => j !== i))} />
    </div>)}
    <Btn size="sm" icon="plus" onClick={() => setRows([...rows, { label: '', type: 'earning', amount: '' }])}>Add line</Btn>
  </Modal>;
}

function CompleteExit({ x, today, onClose, onDone }) {
  const open = (x.checklist || []).filter((c) => !c.done).length; const [letters, setLetters] = useState(true); const [run, busy] = useAction();
  return <Modal title={`Complete exit for ${x.employee.full_name}`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.post(`/exits/${x.id}/complete`, { force: true, issue_letters: letters }), 'Exit completed')) onDone(); }}>Complete exit</Btn></>}>
    <div className="stack">
      {open > 0 && <div className="err-box">{open} clearance item{open === 1 ? ' is' : 's are'} still open.</div>}
      <div>Settlement payable: <b>{inr(x.fnf?.net_payable)}</b>. Pay it through your bank, then complete here.</div>
      <div>The employee is marked exited from {fmtDate(x.last_working_day)}{x.last_working_day <= today ? ' and their login is switched off now' : ', and their login is switched off after that day'}. Open assets are marked returned.</div>
      <label className="check"><input type="checkbox" checked={letters} onChange={(e) => setLetters(e.target.checked)} /> Issue relieving and experience letters</label>
    </div>
  </Modal>;
}

function HrInterview({ x, onClose, onDone }) {
  const [a, setA] = useState(x.interview || {}); const [run, busy] = useAction();
  return <Modal title="Exit interview" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.post(`/exits/${x.id}/interview`, { answers: a }), 'Saved')) onDone(); }}>Save</Btn></>}>
    <div className="form">{INTERVIEW_QS.map(([k, q]) => <Field key={k} label={q} full><Input value={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.value })} /></Field>)}</div>
  </Modal>;
}
