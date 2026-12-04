import React, { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Field, Input, Select, Text, Loading, Empty, ErrorBox, Tabs, Modal, fmtDate, inr } from '../ui.jsx';
import { TaskList, DocumentsCard } from './shared.jsx';
import { LetterModal } from './Letters.jsx';
import { LoginResult } from './Employees.jsx';
import { EMP_TYPE } from './Profile.jsx';

const opts = (list) => list.map((x) => ({ value: x.id, label: x.name || x.full_name }));

export default function Onboarding() {
  const [tab, setTab] = useState('joiners');
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Onboarding</h1>
    <Tabs value={tab} onChange={setTab} tabs={[['joiners', 'New joiners'], ['candidates', 'Offers and candidates']]} />
    {tab === 'joiners' ? <Joiners /> : <Candidates />}
  </div>;
}

function Joiners() {
  const { go } = useApp(); const { data, error, reload } = useApi('/onboarding'); const [open, setOpen] = useState(null);
  return <><ErrorBox>{error}</ErrorBox>
    {!data ? <Loading /> : data.length === 0 ? <Card><Empty>Everyone has finished onboarding</Empty></Card> : <div className="grid g2">{data.map((x) => <Card key={x.employee.id}>
      <div className="row"><div style={{ flex: 1 }}><b>{x.employee.full_name}</b><div className="small muted">{x.employee.designation_name} · joins {fmtDate(x.employee.date_of_joining)}</div></div><b>{x.done}/{x.total}</b></div>
      <div className="bar" style={{ margin: '10px 0' }}><i style={{ width: `${Math.round(x.done / x.total * 100)}%` }} /></div>
      <div className="row">{x.overdue > 0 ? <span className="badge b-bad">{x.overdue} overdue</span> : <span className="small muted">On track</span>}<span className="sp" /><Btn size="sm" onClick={() => go('employees', { id: x.employee.id })}>Profile</Btn><Btn size="sm" kind="primary" onClick={() => setOpen(x.employee)}>Checklist</Btn></div>
    </Card>)}</div>}
    {open && <JoinerModal emp={open} onClose={() => { setOpen(null); reload(); }} />}
  </>;
}

function JoinerModal({ emp, onClose }) {
  const { data, reload } = useApi(`/employees/${emp.id}`);
  return <Modal wide title={emp.full_name} onClose={onClose} footer={<Btn kind="primary" onClick={onClose}>Done</Btn>}>
    {!data ? <Loading /> : <div className="stack"><TaskList tasks={data.onboarding} employeeId={emp.id} onChange={reload} canTick={() => true} addable /><DocumentsCard employeeId={emp.id} docs={data.documents} onChange={reload} /></div>}
  </Modal>;
}

function Candidates() {
  const { data, error, reload } = useApi('/candidates'); const [edit, setEdit] = useState(null); const [letter, setLetter] = useState(null); const [join, setJoin] = useState(null); const [run, busy] = useAction();
  const status = async (c, s) => { if (await run(() => api.post(`/candidates/${c.id}/status`, { status: s }), 'Updated')) reload(); };
  return <><div className="row"><span className="sp" /><Btn kind="primary" icon="plus" onClick={() => setEdit({})}>Add candidate</Btn></div>
    <ErrorBox>{error}</ErrorBox>
    {!data ? <Loading /> : data.length === 0 ? <Card><Empty>No candidates yet. Add one to prepare an offer letter.</Empty></Card> : data.map((c) => <Card key={c.id}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ flex: 1, minWidth: 200 }}><b>{c.name}</b> <Badge s={c.status} /><div className="small muted">{c.designation_name || 'Role not set'}{c.department_name ? ` · ${c.department_name}` : ''}</div>
          <div className="small">{c.offered_ctc ? `${inr(c.offered_ctc)} a year` : 'CTC not set'}{c.expected_doj ? ` · joining ${fmtDate(c.expected_doj)}` : ''}</div>
          {c.letters.map((l) => <button key={l.id} className="btn ghost sm" onClick={() => setLetter(l.id)}>{l.title}</button>)}</div>
        <div className="row">
          {c.status !== 'joined' && <Btn size="sm" onClick={() => setEdit(c)}>Edit</Btn>}
          {['offer_draft', 'offer_sent'].includes(c.status) && <Btn size="sm" disabled={busy} onClick={async () => { const r = await run(() => api.post(`/candidates/${c.id}/offer`), 'Offer letter ready'); if (r) { reload(); setLetter(r.letter.id); } }}>{c.letters.some((l) => l.type === 'offer') ? 'New offer letter' : 'Create offer letter'}</Btn>}
          {c.status === 'offer_sent' && <><Btn size="sm" onClick={() => status(c, 'accepted')}>Accepted</Btn><Btn size="sm" kind="ghost" onClick={() => status(c, 'declined')}>Declined</Btn></>}
          {c.status === 'accepted' && <Btn size="sm" kind="primary" onClick={() => setJoin(c)}>Mark joined</Btn>}
          {c.status === 'joined' && <span className="small muted">Now an employee</span>}
        </div>
      </div>
    </Card>)}
    {edit && <CandidateModal c={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
    {letter && <LetterModal id={letter} onClose={() => setLetter(null)} />}
    {join && <JoinModal c={join} onClose={() => setJoin(null)} onDone={() => { setJoin(null); reload(); }} />}
  </>;
}

function CandidateModal({ c, onClose, onDone }) {
  const { meta } = useApp(); const [run, busy] = useAction();
  const [f, setF] = useState({ name: '', email: '', phone: '', designation_id: '', department_id: '', location_id: meta.locations[0]?.id || '', manager_id: '', offered_ctc: '', expected_doj: '', employment_type: 'full_time', notes: '', ...c });
  const set = (k) => (x) => setF({ ...f, [k]: x.target.value });
  const save = async () => { const body = { ...f, offered_ctc: Number(f.offered_ctc) || 0 }; if (await run(() => (c.id ? api.put(`/candidates/${c.id}`, body) : api.post('/candidates', body)), 'Saved')) onDone(); };
  return <Modal wide title={c.id ? `Edit ${c.name}` : 'Add candidate'} onClose={onClose} footer={<>{c.id && <Btn kind="ghost" onClick={async () => { if (await run(() => api.del(`/candidates/${c.id}`), 'Removed')) onDone(); }}>Remove</Btn>}<span className="sp" /><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !f.name} onClick={save}>Save</Btn></>}>
    <div className="form">
      <Field label="Full name"><Input value={f.name} onChange={set('name')} /></Field>
      <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
      <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
      <Field label="Employment type"><Select placeholder={false} value={f.employment_type} onChange={set('employment_type')} options={Object.entries(EMP_TYPE).map(([value, label]) => ({ value, label }))} /></Field>
      <Field label="Designation"><Select value={f.designation_id} onChange={set('designation_id')} options={opts(meta.designations)} /></Field>
      <Field label="Department"><Select value={f.department_id} onChange={set('department_id')} options={opts(meta.departments)} /></Field>
      <Field label="Reports to"><Select value={f.manager_id} onChange={set('manager_id')} placeholder="No manager" options={opts(meta.employees)} /></Field>
      <Field label="Location"><Select value={f.location_id} onChange={set('location_id')} options={opts(meta.locations)} /></Field>
      <Field label="Offered annual CTC (₹)"><Input type="number" value={f.offered_ctc} onChange={set('offered_ctc')} /></Field>
      <Field label="Expected joining date"><Input type="date" value={f.expected_doj} onChange={set('expected_doj')} /></Field>
      <Field label="Notes" full><Text rows={2} value={f.notes} onChange={set('notes')} /></Field>
    </div>
  </Modal>;
}

function JoinModal({ c, onClose, onDone }) {
  const [f, setF] = useState({ date_of_joining: c.expected_doj || '', email: '', create_login: true, issue_appointment: true }); const [run, busy] = useAction(); const [login, setLogin] = useState(null);
  if (login) return <LoginResult login={login} onClose={onDone} />;
  return <Modal title={`${c.name} has joined`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !f.date_of_joining} onClick={async () => { const r = await run(() => api.post(`/candidates/${c.id}/join`, f), 'Employee record created'); if (r) { if (r.login) setLogin(r.login); else onDone(); } }}>Create employee</Btn></>}>
    <div className="form">
      <Field label="Date of joining"><Input type="date" value={f.date_of_joining} onChange={(x) => setF({ ...f, date_of_joining: x.target.value })} /></Field>
      <Field label="Work email" hint={`Leave blank to use ${c.email || 'their email'}`}><Input type="email" value={f.email} onChange={(x) => setF({ ...f, email: x.target.value })} /></Field>
      <label className="check full"><input type="checkbox" checked={f.create_login} onChange={(x) => setF({ ...f, create_login: x.target.checked })} /> Create a login with a temporary password</label>
      <label className="check full"><input type="checkbox" checked={f.issue_appointment} onChange={(x) => setF({ ...f, issue_appointment: x.target.checked })} /> Issue the appointment letter</label>
      <div className="full small muted">The onboarding checklist is created and the manager is told.</div>
    </div>
  </Modal>;
}
