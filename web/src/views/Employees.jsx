import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Field, Input, Select, Text, Loading, Empty, ErrorBox, Avatar, Tabs, Modal, Confirm, fmtDate, inr } from '../ui.jsx';
import { DocumentsCard, TaskList, SalaryTable } from './shared.jsx';
import { EMP_TYPE } from './Profile.jsx';
import { MonthCalendar } from './Attendance.jsx';
import { ApplyLeave } from './Leave.jsx';
import { LetterModal } from './Letters.jsx';
import { SalaryPackageModal, KIND_LABEL } from './SalaryPackage.jsx';

const STATUSES = [['', 'Current staff'], ['probation', 'On probation'], ['active', 'Confirmed'], ['notice', 'Serving notice'], ['exited', 'Exited']];
const opts = (list) => list.map((x) => ({ value: x.id, label: x.name || x.full_name }));
const objOpts = (o) => Object.entries(o).map(([value, label]) => ({ value, label }));

export default function Employees() {
  const { nav } = useApp(); const [sel, setSel] = useState(nav?.id || null);
  return sel ? <EmployeeDetail id={sel} onBack={() => setSel(null)} /> : <EmployeeList onOpen={setSel} />;
}

function EmployeeList({ onOpen }) {
  const [q, setQ] = useState(''); const [status, setStatus] = useState(''); const [add, setAdd] = useState(false);
  const { data, error, reload } = useApi('/employees', { q, status });
  return <div className="stack" style={{ gap: 16 }}>
    <div className="row"><h1 style={{ flex: 1 }}>Employees</h1><Btn kind="primary" icon="plus" onClick={() => setAdd(true)}>Add employee</Btn></div>
    <div className="row"><Input placeholder="Search name, code or email" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
      <Select placeholder={false} value={status} onChange={(e) => setStatus(e.target.value)} options={STATUSES.map(([value, label]) => ({ value, label }))} style={{ maxWidth: 200 }} /></div>
    <ErrorBox>{error}</ErrorBox>
    <Card flush>{!data ? <Loading /> : data.length === 0 ? <Empty>No employees match</Empty> : <div className="scroll"><table className="t stack"><thead><tr><th>Employee</th><th>Department</th><th>Manager</th><th>Joined</th><th>Status</th><th className="right">CTC</th></tr></thead><tbody>
      {data.map((e) => <tr key={e.id} style={{ cursor: 'pointer' }} onClick={() => onOpen(e.id)}>
        <td><div className="row" style={{ flexWrap: 'nowrap' }}><Avatar name={e.full_name} photo={e.photo} /><div><b>{e.full_name}</b><div className="small muted">{e.emp_code} · {e.designation_name}</div></div></div></td>
        <td>{e.department_name}</td><td>{e.manager_name}</td><td className="nowrap">{fmtDate(e.date_of_joining)}</td><td><Badge s={e.status} /></td><td className="right nowrap">{e.ctc_annual ? inr(e.ctc_annual) : ''}</td></tr>)}
    </tbody></table></div>}</Card>
    {add && <AddEmployee onClose={() => setAdd(false)} onDone={(id) => { setAdd(false); reload(); onOpen(id); }} />}
  </div>;
}

export function LoginResult({ login, onClose }) {
  return <Modal title="Login created" onClose={onClose} footer={<Btn kind="primary" onClick={onClose}>Done</Btn>}>
    <p style={{ marginTop: 0 }}>Share these with the employee in person or over a call. They should change the password after signing in.</p>
    <div className="kvg"><div><span>Email</span> {login.email}</div><div><span>Temporary password</span> <code>{login.temporary_password}</code></div><div><span>Role</span> {login.role}</div></div>
  </Modal>;
}

function AddEmployee({ onClose, onDone }) {
  const { meta, me } = useApp(); const [run, busy] = useAction(); const [login, setLogin] = useState(null); const [newId, setNewId] = useState(null);
  const [f, setF] = useState({ first_name: '', last_name: '', email: '', phone: '', gender: '', dob: '', department_id: '', designation_id: '', location_id: meta.locations[0]?.id || '', manager_id: '', employment_type: 'full_time', date_of_joining: me.today, ctc_annual: '', create_login: true });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async () => { const r = await run(() => api.post('/employees', { ...f, ctc_annual: Number(f.ctc_annual) || 0 }), 'Employee added'); if (r) { if (r.login) { setNewId(r.employee.id); setLogin(r.login); } else onDone(r.employee.id); } };
  if (login) return <LoginResult login={login} onClose={() => onDone(newId)} />;
  return <Modal wide title="Add employee" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !f.first_name || !f.date_of_joining} onClick={save}>Add employee</Btn></>}>
    <div className="form">
      <Field label="First name"><Input value={f.first_name} onChange={set('first_name')} /></Field>
      <Field label="Last name"><Input value={f.last_name} onChange={set('last_name')} /></Field>
      <Field label="Work email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
      <Field label="Mobile"><Input type="tel" value={f.phone} onChange={set('phone')} /></Field>
      <Field label="Gender" hint="Used for gender specific leave"><Select value={f.gender} onChange={set('gender')} options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'other', label: 'Other' }]} /></Field>
      <Field label="Date of birth"><Input type="date" value={f.dob} onChange={set('dob')} /></Field>
      <Field label="Department"><Select value={f.department_id} onChange={set('department_id')} options={opts(meta.departments)} /></Field>
      <Field label="Designation"><Select value={f.designation_id} onChange={set('designation_id')} options={opts(meta.designations)} /></Field>
      <Field label="Reports to"><Select value={f.manager_id} onChange={set('manager_id')} options={opts(meta.employees)} placeholder="No manager" /></Field>
      <Field label="Location"><Select value={f.location_id} onChange={set('location_id')} options={opts(meta.locations)} /></Field>
      <Field label="Employment type"><Select placeholder={false} value={f.employment_type} onChange={set('employment_type')} options={objOpts(EMP_TYPE)} /></Field>
      <Field label="Date of joining"><Input type="date" value={f.date_of_joining} onChange={set('date_of_joining')} /></Field>
      <Field label="Annual CTC (₹)"><Input type="number" min="0" value={f.ctc_annual} onChange={set('ctc_annual')} /></Field>
      <label className="check full"><input type="checkbox" checked={f.create_login} onChange={set('create_login')} disabled={!f.email} /> Create a login with a temporary password</label>
      <div className="full small muted">The standard onboarding checklist is added automatically.</div>
    </div>
  </Modal>;
}

function EmployeeDetail({ id, onBack }) {
  const { isAdmin, me, reloadMeta } = useApp(); const [tab, setTab] = useState('about'); const [modal, setModal] = useState(null);
  const { data, error, reload } = useApi(`/employees/${id}`); const [run, busy] = useAction();
  const lv = useApi(tab === 'leave' ? '/leave/balances' : null, { employee_id: id }); const lr = useApi(tab === 'leave' ? '/leave/requests' : null, { employee_id: id });
  const letters = useApi(tab === 'letters' ? '/letters' : null, { employee_id: id });
  if (error) return <div className="stack"><Btn icon="back" onClick={onBack}>Employees</Btn><ErrorBox>{error}</ErrorBox></div>;
  if (!data) return <Loading />;
  const e = data.employee; const close = () => setModal(null); const done = () => { setModal(null); reload(); reloadMeta(); };
  return <div className="stack" style={{ gap: 16 }}>
    <div><Btn size="sm" kind="ghost" icon="back" onClick={onBack}>Employees</Btn></div>
    <Card><div className="row">
      <Avatar lg name={e.full_name} photo={e.photo} />
      <div style={{ flex: 1, minWidth: 180 }}><h1 style={{ fontSize: 22 }}>{e.full_name}</h1><div className="muted">{e.designation_name} · {e.department_name}</div><div className="small muted">{e.emp_code} · {e.email} · Joined {fmtDate(e.date_of_joining)}</div></div>
      <Badge s={e.status} />
    </div>
      <div className="row" style={{ marginTop: 12 }}>
        {e.status === 'probation' && <><Btn size="sm" kind="primary" onClick={() => setModal('confirm')}>Confirm employee</Btn><Btn size="sm" onClick={() => setModal('extend')}>Extend probation</Btn><span className="small muted">Probation ends {fmtDate(e.probation_end)}</span></>}
        {['active', 'probation'].includes(e.status) && !data.exit?.status?.match(/submitted|approved|clearance/) && <Btn size="sm" kind="ghost" icon="door" onClick={() => setModal('exit')}>Start exit</Btn>}
      </div>
    </Card>
    <Tabs value={tab} onChange={setTab} tabs={[['about', 'Details'], ['salary', 'Salary package'], ['attendance', 'Attendance'], ['leave', 'Leave'], ['docs', 'Documents'], ['onboarding', 'Onboarding'], ['assets', 'Assets'], ['letters', 'Letters'], ['login', 'Login']]} />
    {tab === 'about' && <EditEmployee e={e} onDone={() => { reload(); reloadMeta(); }} />}
    {tab === 'salary' && <><Card title={`Salary package${e.ctc_annual ? `: ${inr(e.ctc_annual)} a year` : ''}`} actions={<div className="row"><Btn size="sm" onClick={() => setModal('salary')}>Edit salary package</Btn><Btn size="sm" kind="primary" onClick={() => setModal('increment')}>Increment or promotion</Btn></div>}>
        {(e.salary_overrides?.basic_pct_of_ctc || e.salary_overrides?.hra_pct_of_basic !== undefined || e.salary_overrides?.allowances?.length) ? <div className="small muted" style={{ marginBottom: 8 }}>Custom package for {e.first_name}{e.salary_overrides.basic_pct_of_ctc ? `, basic ${e.salary_overrides.basic_pct_of_ctc}% of CTC` : ''}{e.salary_overrides.hra_pct_of_basic !== undefined ? `, HRA ${e.salary_overrides.hra_pct_of_basic}% of basic` : ''}{e.salary_overrides.allowances?.length ? `, ${e.salary_overrides.allowances.map((a) => a.label).join(', ')}` : ''}.</div> : <div className="small muted" style={{ marginBottom: 8 }}>Uses the company default split. Edit the package to set a different basic, HRA or fixed allowances for {e.first_name}.</div>}
        <SalaryTable structure={data.structure} /></Card>
      <Card title="Revision history">{data.revisions.length === 0 ? <Empty>No revisions</Empty> : data.revisions.map((r) => <div key={r.id} className="list-item"><b style={{ minWidth: 110 }}>{fmtDate(r.effective_from)}</b><span>{inr(r.ctc_annual)}</span>{r.previous_ctc > 0 && r.previous_ctc !== r.ctc_annual && <span className="small muted">from {inr(r.previous_ctc)}</span>}<span className="sp" />{r.kind && r.kind !== 'correction' && <Badge s="approved">{KIND_LABEL[r.kind]}</Badge>}<span className="small muted">{r.reason}</span>{r.letter_id && <Btn size="sm" kind="ghost" icon="download" onClick={() => setTab('letters')}>Letter</Btn>}</div>)}</Card></>}
    {tab === 'attendance' && <MonthCalendar employeeId={id} today={me.today} />}
    {tab === 'leave' && <>
      <Card title="Balances this year" actions={<div className="row"><Btn size="sm" onClick={() => setModal('adjust')}>Adjust balance</Btn><Btn size="sm" kind="primary" onClick={() => setModal('leave')}>Record leave</Btn></div>}>
        {!lv.data ? <Loading /> : <div className="grid g4">{lv.data.filter((b) => !b.unlimited).map((b) => <div key={b.code} className="stat"><b style={{ color: b.color }}>{b.available}</b><span>{b.name}</span><span className="small muted">{b.entitled} credited{b.adjustment ? `, ${b.adjustment > 0 ? '+' : ''}${b.adjustment} adjusted` : ''}, {b.used} used</span></div>)}</div>}
      </Card>
      <Card flush title="Requests">{!lr.data ? <Loading /> : lr.data.length === 0 ? <Empty>No leave taken</Empty> : lr.data.map((r) => <div key={r.id} className="list-item" style={{ padding: '10px 18px' }}><b style={{ color: r.type?.color, minWidth: 40 }}>{r.type?.code}</b><span style={{ flex: 1 }}>{fmtDate(r.from_date)}{r.to_date !== r.from_date ? ` to ${fmtDate(r.to_date)}` : ''} · {r.days} day{r.days === 1 ? '' : 's'}</span><Badge s={r.status} />
        {['approved', 'pending'].includes(r.status) && <Btn size="sm" kind="ghost" onClick={async () => { if (await run(() => api.post(`/leave/requests/${r.id}/cancel`), 'Leave cancelled')) { lr.reload(); lv.reload(); } }}>Cancel</Btn>}</div>)}</Card>
    </>}
    {tab === 'docs' && <DocumentsCard employeeId={id} docs={data.documents} onChange={reload} />}
    {tab === 'onboarding' && <TaskList tasks={data.onboarding} employeeId={id} onChange={reload} canTick={() => true} addable />}
    {tab === 'assets' && <Assets e={e} assets={data.assets} onChange={reload} />}
    {tab === 'letters' && <IssuedLetters employeeId={id} list={letters} />}
    {tab === 'login' && <Card title="Login">
      {data.login ? <div className="kvg"><div><span>Email</span> {data.login.email}</div><div><span>Role</span> {data.login.role}</div><div><span>Status</span> {data.login.active ? 'Active' : 'Disabled'}</div><div><span>Last sign in</span> {data.login.last_login ? fmtDate(data.login.last_login) : 'Never'}</div></div> : <p className="muted">This employee cannot sign in yet.</p>}
      <div className="row" style={{ marginTop: 12 }}><Btn kind="primary" disabled={!e.email} onClick={() => setModal('login')}>{data.login ? 'Reset password' : 'Create login'}</Btn>{!e.email && <span className="small muted">Add a work email first</span>}</div>
    </Card>}

    {modal === 'confirm' && <Confirm title={`Confirm ${e.full_name}`} text="This ends probation today and issues a confirmation letter." okLabel="Confirm" onClose={close} onOk={async () => { await api.post(`/employees/${id}/confirm`, {}); done(); return true; }} />}
    {modal === 'extend' && <ExtendProbation e={e} onClose={close} onDone={done} />}
    {modal === 'salary' && <SalaryPackageModal e={e} onClose={close} onDone={() => { done(); reloadMeta(); }} />}
    {modal === 'increment' && <SalaryPackageModal e={e} kind="increment" onClose={close} onDone={() => { done(); reloadMeta(); }} />}
    {modal === 'leave' && <ApplyLeave employeeId={id} today={me.today} onClose={close} onDone={() => { setModal(null); lv.reload(); lr.reload(); }} />}
    {modal === 'adjust' && <AdjustLeave employeeId={id} today={me.today} onClose={close} onDone={() => { setModal(null); lv.reload(); }} />}
    {modal === 'exit' && <StartExit e={e} today={me.today} onClose={close} onDone={done} />}
    {modal === 'login' && <CreateLogin e={e} existing={data.login} isAdmin={isAdmin} onClose={close} onDone={reload} />}
  </div>;
}

function EditEmployee({ e, onDone }) {
  const { meta } = useApp(); const [run, busy] = useAction();
  const init = () => ({ first_name: e.first_name, last_name: e.last_name, email: e.email, personal_email: e.personal_email, phone: e.phone, dob: e.dob, gender: e.gender, department_id: e.department_id, designation_id: e.designation_id, location_id: e.location_id, manager_id: e.manager_id, employment_type: e.employment_type, date_of_joining: e.date_of_joining, probation_end: e.probation_end, notice_days: e.notice_days, pan: e.pan, uan: e.uan, esic_no: e.esic_no, aadhaar_last4: e.aadhaar_last4, address: e.address, bank: { account_name: '', account_no: '', ifsc: '', bank_name: '', ...(e.bank || {}) } });
  const [f, setF] = useState(init); useEffect(() => setF(init()), [e.id, e.updated_at]); // eslint-disable-line
  const set = (k) => (x) => setF({ ...f, [k]: x.target.value }); const setB = (k) => (x) => setF({ ...f, bank: { ...f.bank, [k]: x.target.value } });
  return <Card title="Employee details"><div className="form">
    <Field label="First name"><Input value={f.first_name} onChange={set('first_name')} /></Field>
    <Field label="Last name"><Input value={f.last_name} onChange={set('last_name')} /></Field>
    <Field label="Work email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
    <Field label="Personal email"><Input type="email" value={f.personal_email} onChange={set('personal_email')} /></Field>
    <Field label="Mobile"><Input value={f.phone} onChange={set('phone')} /></Field>
    <Field label="Date of birth"><Input type="date" value={f.dob} onChange={set('dob')} /></Field>
    <Field label="Gender"><Select value={f.gender} onChange={set('gender')} options={[{ value: 'female', label: 'Female' }, { value: 'male', label: 'Male' }, { value: 'other', label: 'Other' }]} /></Field>
    <Field label="Department"><Select value={f.department_id} onChange={set('department_id')} options={opts(meta.departments)} /></Field>
    <Field label="Designation"><Select value={f.designation_id} onChange={set('designation_id')} options={opts(meta.designations)} /></Field>
    <Field label="Reports to"><Select value={f.manager_id} onChange={set('manager_id')} placeholder="No manager" options={opts(meta.employees.filter((x) => x.id !== e.id))} /></Field>
    <Field label="Location"><Select value={f.location_id} onChange={set('location_id')} options={opts(meta.locations)} /></Field>
    <Field label="Employment type"><Select placeholder={false} value={f.employment_type} onChange={set('employment_type')} options={objOpts(EMP_TYPE)} /></Field>
    <Field label="Date of joining"><Input type="date" value={f.date_of_joining} onChange={set('date_of_joining')} /></Field>
    <Field label="Probation ends"><Input type="date" value={f.probation_end} onChange={set('probation_end')} /></Field>
    <Field label="Notice period (days)"><Input type="number" value={f.notice_days} onChange={set('notice_days')} /></Field>
    <Field label="PAN"><Input value={f.pan} onChange={(x) => setF({ ...f, pan: x.target.value.toUpperCase() })} /></Field>
    <Field label="UAN"><Input value={f.uan} onChange={set('uan')} /></Field>
    <Field label="ESIC number"><Input value={f.esic_no} onChange={set('esic_no')} /></Field>
    <Field label="Aadhaar last 4 digits" hint="Only the last 4 digits are stored"><Input inputMode="numeric" maxLength={4} value={f.aadhaar_last4} onChange={set('aadhaar_last4')} /></Field>
    <Field label="Address" full><Text rows={2} value={f.address} onChange={set('address')} /></Field>
    <Field label="Bank account name"><Input value={f.bank.account_name} onChange={setB('account_name')} /></Field>
    <Field label="Account number"><Input value={f.bank.account_no} onChange={setB('account_no')} /></Field>
    <Field label="IFSC"><Input value={f.bank.ifsc} onChange={(x) => setF({ ...f, bank: { ...f.bank, ifsc: x.target.value.toUpperCase() } })} /></Field>
    <Field label="Bank"><Input value={f.bank.bank_name} onChange={setB('bank_name')} /></Field>
    <div className="row full" style={{ justifyContent: 'flex-end' }}><Btn onClick={() => setF(init())}>Reset</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.put(`/employees/${e.id}`, { ...f, notice_days: Number(f.notice_days) || 0, manager_id: f.manager_id || null }), 'Saved')) onDone(); }}>Save changes</Btn></div>
  </div></Card>;
}

function ExtendProbation({ e, onClose, onDone }) {
  const [months, setMonths] = useState(3); const [run, busy] = useAction();
  return <Modal title="Extend probation" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.post(`/employees/${e.id}/extend-probation`, { months }), 'Probation extended')) onDone(); }}>Extend</Btn></>}>
    <p style={{ marginTop: 0 }}>Probation currently ends {fmtDate(e.probation_end)}.</p>
    <Field label="Extend by"><Select placeholder={false} value={months} onChange={(x) => setMonths(Number(x.target.value))} options={[1, 2, 3, 6].map((m) => ({ value: m, label: `${m} month${m === 1 ? '' : 's'}` }))} /></Field>
  </Modal>;
}

function AdjustLeave({ employeeId, today, onClose, onDone }) {
  const { meta } = useApp(); const [f, setF] = useState({ leave_type_id: '', days: '', reason: '', year: today.slice(0, 4) }); const [run, busy] = useAction();
  return <Modal title="Adjust leave balance" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !f.leave_type_id || !Number(f.days)} onClick={async () => { if (await run(() => api.post('/leave/adjustments', { ...f, employee_id: employeeId, days: Number(f.days) }), 'Balance adjusted')) onDone(); }}>Save</Btn></>}>
    <div className="form">
      <Field label="Leave type"><Select value={f.leave_type_id} onChange={(x) => setF({ ...f, leave_type_id: x.target.value })} options={meta.leave_types.filter((t) => t.code !== 'LOP').map((t) => ({ value: t.id, label: t.name }))} /></Field>
      <Field label="Days" hint="Use a minus sign to deduct"><Input type="number" step="0.5" value={f.days} onChange={(x) => setF({ ...f, days: x.target.value })} /></Field>
      <Field label="Year"><Input type="number" value={f.year} onChange={(x) => setF({ ...f, year: x.target.value })} /></Field>
      <Field label="Reason" full><Input value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })} /></Field>
    </div>
  </Modal>;
}

function StartExit({ e, today, onClose, onDone }) {
  const add = (d, n) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);
  const [f, setF] = useState({ reason: 'Resignation', reason_detail: '', resignation_date: today, last_working_day: add(today, e.notice_days || 30) }); const [run, busy] = useAction();
  return <Modal title={`Start exit for ${e.full_name}`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="danger" disabled={busy} onClick={async () => { if (await run(() => api.post('/exits', { ...f, employee_id: e.id }), 'Exit started')) onDone(); }}>Start exit</Btn></>}>
    <div className="form">
      <Field label="Type" full><Select placeholder={false} value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })} options={['Resignation', 'Termination', 'End of contract', 'Retirement', 'Absconding'].map((v) => ({ value: v, label: v }))} /></Field>
      <Field label="Resignation or notice date"><Input type="date" value={f.resignation_date} onChange={(x) => setF({ ...f, resignation_date: x.target.value })} /></Field>
      <Field label="Last working day"><Input type="date" value={f.last_working_day} onChange={(x) => setF({ ...f, last_working_day: x.target.value })} /></Field>
      <Field label="Notes" full><Text rows={2} value={f.reason_detail} onChange={(x) => setF({ ...f, reason_detail: x.target.value })} /></Field>
      <div className="full small muted">The employee moves to notice, and the exit appears under Exits for clearance and settlement.</div>
    </div>
  </Modal>;
}

export function CreateLogin({ e, existing, isAdmin, onClose, onDone }) {
  const [role, setRole] = useState(existing?.role || 'employee'); const [res, setRes] = useState(null); const [run, busy] = useAction();
  if (res) return <LoginResult login={res} onClose={() => { onClose(); onDone(); }} />;
  const roles = [['employee', 'Employee'], ['manager', 'Manager'], ['hr', 'HR'], ...(isAdmin ? [['admin', 'Admin']] : [])];
  return <Modal title={existing ? 'Reset password' : 'Create login'} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { const r = await run(() => api.post(`/employees/${e.id}/login`, { role })); if (r) setRes(r); }}>{existing ? 'Reset' : 'Create'}</Btn></>}>
    <p style={{ marginTop: 0 }}>A temporary password is generated for {e.email}.</p>
    <Field label="Role"><Select placeholder={false} value={role} onChange={(x) => setRole(x.target.value)} options={roles.map(([value, label]) => ({ value, label }))} /></Field>
  </Modal>;
}

function Assets({ e, assets, onChange }) {
  const [f, setF] = useState({ name: '', tag: '' }); const [run, busy] = useAction();
  return <Card title="Assets issued">
    <div className="row" style={{ marginBottom: 10 }}><Input placeholder="Asset, for example Laptop" value={f.name} onChange={(x) => setF({ ...f, name: x.target.value })} style={{ flex: 2, minWidth: 160 }} /><Input placeholder="Serial or tag" value={f.tag} onChange={(x) => setF({ ...f, tag: x.target.value })} style={{ flex: 1, minWidth: 120 }} />
      <Btn icon="plus" disabled={busy || !f.name} onClick={async () => { if (await run(() => api.post(`/employees/${e.id}/assets`, f), 'Asset added')) { setF({ name: '', tag: '' }); onChange(); } }}>Issue</Btn></div>
    {assets.length === 0 ? <Empty>No assets issued</Empty> : assets.map((a) => <div key={a.id} className="list-item"><div style={{ flex: 1 }}><b>{a.name}</b> <span className="small muted">{a.tag}</span><div className="small muted">Issued {fmtDate(a.issued_on)}{a.returned_on ? ` · returned ${fmtDate(a.returned_on)}` : ''}</div></div>
      {!a.returned_on && <Btn size="sm" onClick={async () => { if (await run(() => api.put(`/assets/${a.id}/return`), 'Marked returned')) onChange(); }}>Mark returned</Btn>}
      <Btn size="sm" kind="ghost" icon="x" aria-label="Remove" onClick={async () => { if (await run(() => api.del(`/assets/${a.id}`))) onChange(); }} /></div>)}
  </Card>;
}

function IssuedLetters({ employeeId, list }) {
  const { meta } = useApp(); const [type, setType] = useState('salary_certificate'); const [open, setOpen] = useState(null); const [run, busy] = useAction();
  return <Card title="Letters">
    <div className="row" style={{ marginBottom: 10 }}><Select placeholder={false} value={type} onChange={(x) => setType(x.target.value)} options={Object.entries(meta.letter_types).filter(([k]) => k !== 'offer').map(([value, label]) => ({ value, label }))} style={{ maxWidth: 280 }} />
      <Btn kind="primary" disabled={busy} onClick={async () => { const l = await run(() => api.post('/letters', { type, employee_id: employeeId }), 'Letter issued'); if (l) { list.reload(); setOpen(l.id); } }}>Issue letter</Btn></div>
    {!list.data ? <Loading /> : list.data.length === 0 ? <Empty>No letters yet</Empty> : list.data.map((l) => <div key={l.id} className="list-item"><div style={{ flex: 1 }}><b>{l.title}</b><div className="small muted">{l.ref_no} · {fmtDate(l.issued_on)}</div></div><Btn size="sm" icon="eye" onClick={() => setOpen(l.id)}>View</Btn></div>)}
    {open && <LetterModal id={open} onClose={() => setOpen(null)} />}
  </Card>;
}
