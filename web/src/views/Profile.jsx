import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Field, Input, Select, Text, Loading, Empty, ErrorBox, Avatar, Tabs, Modal, fmtDate, inr } from '../ui.jsx';
import { DocumentsCard, TaskList, SalaryTable } from './shared.jsx';

const KV = ({ rows }) => <div className="kvg">{rows.filter(([, v]) => v !== undefined).map(([k, v]) => <div key={k}><span>{k}</span> {v || '—'}</div>)}</div>;
export const EMP_TYPE = { full_time: 'Full time', part_time: 'Part time', contract: 'Contract', intern: 'Intern' };


export default function Profile() {
  const { me, refresh } = useApp(); const [tab, setTab] = useState('about'); const [k, setK] = useState(0);
  const { data, error, reload } = useApi(me.employee ? `/employees/${me.employee.id}` : null, {}, [k]);
  if (!me.employee) return <div className="stack" style={{ gap: 16 }}><h1>My profile</h1><Card><KV rows={[['Login', me.user.email], ['Role', me.user.role]]} /></Card><PasswordCard /></div>;
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!data) return <Loading />;
  const e = data.employee; const again = () => { setK(k + 1); refresh(); };
  return <div className="stack" style={{ gap: 16 }}>
    <Card><div className="row"><Avatar lg name={e.full_name} photo={e.photo} /><div style={{ flex: 1 }}><h1 style={{ fontSize: 22 }}>{e.full_name}</h1><div className="muted">{e.designation_name} · {e.department_name}</div><div className="small muted">{e.emp_code} · Joined {fmtDate(e.date_of_joining)}</div></div><Badge s={e.status} /></div></Card>
    <Tabs value={tab} onChange={setTab} tabs={[['about', 'About'], ['bank', 'Bank and tax'], ['salary', 'Salary'], ['docs', 'Documents'], ...(data.onboarding.some((t) => !t.done) ? [['onb', 'Onboarding']] : []), ['exit', 'Resignation'], ['security', 'Password']]} />
    {tab === 'about' && <About e={e} onDone={again} />}
    {tab === 'bank' && <BankTax e={e} onDone={again} />}
    {tab === 'salary' && <><Card title={`Salary structure${e.ctc_annual ? `: ${inr(e.ctc_annual)} a year` : ''}`}><SalaryTable structure={data.structure} /></Card>
      {data.revisions?.length > 0 && <Card title="Salary history">{data.revisions.map((r) => <div key={r.id} className="list-item"><b style={{ minWidth: 110 }}>{fmtDate(r.effective_from)}</b><span>{inr(r.ctc_annual)} a year</span><span className="sp" /><span className="small muted">{r.reason}</span></div>)}</Card>}
      {data.assets?.length > 0 && <Card title="Company assets with you">{data.assets.map((a) => <div key={a.id} className="list-item"><b>{a.name}</b><span className="small muted">{a.tag}</span><span className="sp" /><span className="small">{a.returned_on ? `Returned ${fmtDate(a.returned_on)}` : `Since ${fmtDate(a.issued_on)}`}</span></div>)}</Card>}</>}
    {tab === 'docs' && <DocumentsCard employeeId={e.id} docs={data.documents} onChange={reload} />}
    {tab === 'onb' && <TaskList tasks={data.onboarding} employeeId={e.id} onChange={reload} canTick={(t) => t.owner === 'employee'} />}
    {tab === 'exit' && <MyExit e={e} onDone={again} />}
    {tab === 'security' && <PasswordCard />}
  </div>;
}

function About({ e, onDone }) {
  const [f, setF] = useState({ phone: e.phone, personal_email: e.personal_email, address: e.address, blood_group: e.blood_group, marital_status: e.marital_status, emergency_contact: { name: '', relation: '', phone: '', ...(e.emergency_contact || {}) } });
  const [edit, setEdit] = useState(false); const [run, busy] = useAction(); const ec = f.emergency_contact;
  return <div className="grid g2">
    <Card title="Work">
      <KV rows={[['Employee code', e.emp_code], ['Work email', e.email], ['Department', e.department_name], ['Designation', e.designation_name], ['Reports to', e.manager_name], ['Location', e.location_name], ['Type', EMP_TYPE[e.employment_type]], ['Joined', fmtDate(e.date_of_joining)], [e.status === 'probation' ? 'Probation ends' : 'Confirmed', fmtDate(e.status === 'probation' ? e.probation_end : e.confirmation_date)], ['Notice period', `${e.notice_days} days`]]} />
    </Card>
    <Card title="Personal" actions={!edit && <Btn size="sm" onClick={() => setEdit(true)}>Edit</Btn>}>
      {!edit ? <KV rows={[['Mobile', e.phone], ['Personal email', e.personal_email], ['Date of birth', fmtDate(e.dob)], ['Blood group', e.blood_group], ['Marital status', e.marital_status], ['Address', e.address], ['Emergency contact', e.emergency_contact?.name ? `${e.emergency_contact.name} (${e.emergency_contact.relation || 'contact'}) ${e.emergency_contact.phone || ''}` : '']]} /> :
        <div className="form">
          <Field label="Mobile"><Input type="tel" value={f.phone} onChange={(x) => setF({ ...f, phone: x.target.value })} /></Field>
          <Field label="Personal email"><Input type="email" value={f.personal_email} onChange={(x) => setF({ ...f, personal_email: x.target.value })} /></Field>
          <Field label="Blood group"><Select value={f.blood_group} onChange={(x) => setF({ ...f, blood_group: x.target.value })} options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((v) => ({ value: v, label: v }))} /></Field>
          <Field label="Marital status"><Select value={f.marital_status} onChange={(x) => setF({ ...f, marital_status: x.target.value })} options={['Single', 'Married', 'Prefer not to say'].map((v) => ({ value: v, label: v }))} /></Field>
          <Field label="Address" full><Text rows={2} value={f.address} onChange={(x) => setF({ ...f, address: x.target.value })} /></Field>
          <Field label="Emergency contact name"><Input value={ec.name} onChange={(x) => setF({ ...f, emergency_contact: { ...ec, name: x.target.value } })} /></Field>
          <Field label="Relation"><Input value={ec.relation} onChange={(x) => setF({ ...f, emergency_contact: { ...ec, relation: x.target.value } })} /></Field>
          <Field label="Emergency contact phone"><Input type="tel" value={ec.phone} onChange={(x) => setF({ ...f, emergency_contact: { ...ec, phone: x.target.value } })} /></Field>
          <div className="row full" style={{ justifyContent: 'flex-end' }}><Btn onClick={() => setEdit(false)}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.put(`/employees/${e.id}`, f), 'Saved')) { setEdit(false); onDone(); } }}>Save</Btn></div>
        </div>}
    </Card>
  </div>;
}

function BankTax({ e, onDone }) {
  const [b, setB] = useState({ account_name: '', account_no: '', ifsc: '', bank_name: '', ...(e.bank || {}) });
  const [t, setT] = useState({ tax_regime: e.tax_regime || 'new', d: { sec80c: '', sec80d: '', hra_exemption: '', other: '', ...(e.tax_declarations || {}) } }); const [run, busy] = useAction();
  return <div className="grid g2">
    <Card title="Salary account">
      <div className="form">
        <Field label="Account holder name" full><Input value={b.account_name} onChange={(x) => setB({ ...b, account_name: x.target.value })} /></Field>
        <Field label="Account number"><Input inputMode="numeric" value={b.account_no} onChange={(x) => setB({ ...b, account_no: x.target.value.replace(/\s/g, '') })} /></Field>
        <Field label="IFSC"><Input value={b.ifsc} onChange={(x) => setB({ ...b, ifsc: x.target.value.toUpperCase() })} /></Field>
        <Field label="Bank" full><Input value={b.bank_name} onChange={(x) => setB({ ...b, bank_name: x.target.value })} /></Field>
        <div className="full small muted">HR is told when you change this and verifies it before the next payroll.</div>
        <div className="row full" style={{ justifyContent: 'flex-end' }}><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.put(`/employees/${e.id}`, { bank: b }), 'Bank details saved')) onDone(); }}>Save bank details</Btn></div>
      </div>
      <div style={{ marginTop: 14 }}><KV rows={[['PAN', e.pan], ['UAN', e.uan], ['ESIC number', e.esic_no], ['Aadhaar', e.aadhaar_last4 ? `XXXX XXXX ${e.aadhaar_last4}` : '']]} /><div className="small muted">Ask HR to change statutory numbers.</div></div>
    </Card>
    <Card title="Income tax">
      <div className="form">
        <Field label="Tax regime for this year" full><Select placeholder={false} value={t.tax_regime} onChange={(x) => setT({ ...t, tax_regime: x.target.value })} options={[{ value: 'new', label: 'New regime' }, { value: 'old', label: 'Old regime (with deductions)' }]} /></Field>
        {t.tax_regime === 'old' && [['sec80c', 'Section 80C investments (PF is added automatically)'], ['sec80d', 'Section 80D health insurance'], ['hra_exemption', 'HRA exemption (yearly)'], ['other', 'Other deductions']].map(([k, l]) =>
          <Field key={k} label={l} full><Input type="number" min="0" value={t.d[k]} onChange={(x) => setT({ ...t, d: { ...t.d, [k]: x.target.value } })} /></Field>)}
        <div className="full small muted">Monthly TDS is estimated from these declarations. Keep proofs ready for HR.</div>
        <div className="row full" style={{ justifyContent: 'flex-end' }}><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.put(`/employees/${e.id}`, { tax_regime: t.tax_regime, tax_declarations: Object.fromEntries(Object.entries(t.d).map(([k, v]) => [k, Number(v) || 0])) }), 'Tax choice saved')) onDone(); }}>Save</Btn></div>
      </div>
    </Card>
  </div>;
}

const REASONS = ['Better opportunity', 'Higher studies', 'Relocation', 'Personal reasons', 'Health', 'Career change', 'Other'];
function MyExit({ e, onDone }) {
  const { me } = useApp(); const { data, reload } = useApi('/exits', { scope: 'mine' }); const [run, busy] = useAction(); const [form, setForm] = useState(false); const [iv, setIv] = useState(false);
  if (!data) return <Loading />;
  const x = data.filter((r) => r.employee_id === e.id && !['withdrawn', 'rejected'].includes(r.status))[0];
  const past = data.filter((r) => r.employee_id === e.id && ['rejected'].includes(r.status))[0];
  return <>
    {!x ? <Card title="Resign">
      {past && <div className="note" style={{ marginBottom: 10 }}>Your earlier resignation was not accepted{past.manager_comment ? `: ${past.manager_comment}` : ''}.</div>}
      <p style={{ marginTop: 0 }}>Your notice period is {e.notice_days} days. Your manager and HR are told as soon as you submit, and you can withdraw until it is accepted.</p>
      <Btn kind="danger" onClick={() => setForm(true)}>Submit resignation</Btn>
    </Card> : <Card title="Your resignation" actions={<Badge s={x.status} />}>
      <KV rows={[['Submitted', fmtDate(x.resignation_date)], ['Last working day', fmtDate(x.last_working_day)], ['Reason', x.reason], ['Manager note', x.manager_comment]]} />
      {x.status === 'submitted' && <div className="row" style={{ marginTop: 12 }}><Btn disabled={busy} onClick={async () => { if (await run(() => api.post(`/exits/${x.id}/withdraw`), 'Resignation withdrawn')) { reload(); onDone(); } }}>Withdraw</Btn></div>}
      {['approved', 'clearance'].includes(x.status) && <div style={{ marginTop: 12 }}>
        <b>Clearance</b>{(x.checklist || []).map((c, i) => <div key={i} className="check"><input type="checkbox" checked={c.done} disabled readOnly /><span style={{ flex: 1 }}>{c.title}</span></div>)}
        {!x.interview ? <Btn kind="primary" style={{ marginTop: 10 }} onClick={() => setIv(true)}>Fill exit interview</Btn> : <div className="small muted" style={{ marginTop: 8 }}>Exit interview submitted. Thank you.</div>}
      </div>}
      {x.status === 'settled' && <div className="note" style={{ marginTop: 12 }}>Your full and final settlement is complete. Your relieving and experience letters are under My letters.</div>}
    </Card>}
    {form && <ResignModal e={e} today={me.today} onClose={() => setForm(false)} onDone={() => { setForm(false); reload(); onDone(); }} />}
    {iv && <InterviewModal exitId={x.id} onClose={() => setIv(false)} onDone={() => { setIv(false); reload(); }} />}
  </>;
}

function ResignModal({ e, today, onClose, onDone }) {
  const add = (d, n) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
  const [f, setF] = useState({ reason: '', reason_detail: '', last_working_day: add(today, e.notice_days || 30) }); const [run, busy] = useAction();
  return <Modal title="Submit resignation" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="danger" disabled={busy || !f.reason} onClick={async () => { if (await run(() => api.post('/exits', f), 'Resignation submitted')) onDone(); }}>Submit</Btn></>}>
    <div className="form">
      <Field label="Main reason" full><Select value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })} options={REASONS.map((r) => ({ value: r, label: r }))} /></Field>
      <Field label="Anything you want to share" full><Text rows={3} value={f.reason_detail} onChange={(x) => setF({ ...f, reason_detail: x.target.value })} /></Field>
      <Field label="Requested last working day" full hint={`Notice period ends ${fmtDate(add(today, e.notice_days || 30))}. An earlier date may lead to a recovery unless your manager waives it.`}><Input type="date" min={today} value={f.last_working_day} onChange={(x) => setF({ ...f, last_working_day: x.target.value })} /></Field>
    </div>
  </Modal>;
}

export const INTERVIEW_QS = [['liked', 'What did you like most about working here?'], ['improve', 'What should we improve?'], ['manager', 'How was your relationship with your manager?'], ['rejoin', 'Would you consider rejoining in future?'], ['recommend', 'Would you recommend us to a friend? (0 to 10)']];
function InterviewModal({ exitId, onClose, onDone }) {
  const [a, setA] = useState({}); const [run, busy] = useAction();
  return <Modal title="Exit interview" onClose={onClose} footer={<><Btn onClick={onClose}>Later</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.post(`/exits/${exitId}/interview`, { answers: a }), 'Thank you for your feedback')) onDone(); }}>Submit</Btn></>}>
    <div className="form">{INTERVIEW_QS.map(([k, q]) => <Field key={k} label={q} full>{k === 'recommend' ? <Input type="number" min="0" max="10" value={a[k]} onChange={(x) => setA({ ...a, [k]: x.target.value })} /> : <Text rows={2} value={a[k]} onChange={(x) => setA({ ...a, [k]: x.target.value })} />}</Field>)}</div>
  </Modal>;
}

export function PasswordCard() {
  const [f, setF] = useState({ current: '', next: '', again: '' }); const [run, busy] = useAction();
  return <Card title="Change password"><div className="form" style={{ maxWidth: 520 }}>
    <Field label="Current password" full><Input type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
    <Field label="New password" hint="At least 8 characters with letters and a number"><Input type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
    <Field label="Repeat new password"><Input type="password" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></Field>
    <div className="row full" style={{ justifyContent: 'flex-end' }}><Btn kind="primary" disabled={busy || !f.current || !f.next || f.next !== f.again} onClick={async () => { if (await run(() => api.post('/auth/password', { current: f.current, next: f.next }), 'Password changed')) setF({ current: '', next: '', again: '' }); }}>Change password</Btn></div>
  </div></Card>;
}
