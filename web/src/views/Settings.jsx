import React, { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Field, Input, Select, Text, Loading, Empty, Tabs, Modal, fmtDate, ROLE_LABEL } from '../ui.jsx';
import { LoginResult } from './Employees.jsx';
import { SalaryPackages, RolesReporting } from './SalaryPackage.jsx';

export default function Settings() {
  const { isAdmin } = useApp(); const [tab, setTab] = useState('company');
  const s = useApi('/settings');
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Settings</h1>
    {!isAdmin && <div className="note">Only an admin can change company, policy and payroll settings. You can manage the lists.</div>}
    <Tabs value={tab} onChange={setTab} tabs={[['company', 'Company'], ['policy', 'Attendance and leave'], ['payroll', 'Payroll and tax'], ['packages', 'Salary packages'], ['roles', 'Roles and reporting'], ['departments', 'Departments'], ['designations', 'Designations'], ['locations', 'Locations'], ['leave_types', 'Leave types'], ['users', 'Logins'], ...(isAdmin ? [['audit', 'Audit log']] : [])]} />
    {['company', 'policy', 'payroll'].includes(tab) && (!s.data ? <Loading /> : tab === 'company' ? <Company c={s.data.company} onDone={s.reload} ro={!isAdmin} /> : tab === 'policy' ? <Policy p={s.data.policy} onDone={s.reload} ro={!isAdmin} /> : <Payroll p={s.data.payroll} onDone={s.reload} ro={!isAdmin} />)}
    {['departments', 'designations', 'locations', 'leave_types'].includes(tab) && <ListAdmin kind={tab} key={tab} />}
    {tab === 'packages' && <SalaryPackages />}
    {tab === 'roles' && <RolesReporting />}
    {tab === 'users' && <Users />}
    {tab === 'audit' && <Audit />}
  </div>;
}

const SaveBar = ({ ro, busy, onSave }) => ro ? null : <div className="row full" style={{ justifyContent: 'flex-end' }}><Btn kind="primary" disabled={busy} onClick={onSave}>Save</Btn></div>;

function Company({ c, onDone, ro }) {
  const [f, setF] = useState(c); const [run, busy] = useAction(); const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const F = (k, l, p = {}) => <Field label={l} {...p}><Input value={f[k]} disabled={ro} onChange={set(k)} /></Field>;
  return <Card title="Company details (used on letters and payslips)"><div className="form">
    {F('name', 'Company name')}{F('legal_name', 'Legal name')}
    <Field label="Address" full><Text rows={2} disabled={ro} value={f.address} onChange={set('address')} /></Field>
    {F('city', 'City')}{F('state', 'State')}{F('pincode', 'PIN code')}{F('phone', 'Phone')}{F('email', 'HR email')}{F('website', 'Website')}
    {F('pan', 'Company PAN')}{F('tan', 'TAN')}{F('gstin', 'GSTIN')}{F('timezone', 'Time zone')}
    {F('signatory_name', 'Letters signed by')}{F('signatory_title', 'Signatory title')}
    <SaveBar ro={ro} busy={busy} onSave={async () => { if (await run(() => api.put('/settings/company', f), 'Company saved')) onDone(); }} />
  </div></Card>;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function Policy({ p, onDone, ro }) {
  const [f, setF] = useState(p); const [run, busy] = useAction(); const num = (k) => (e) => setF({ ...f, [k]: Number(e.target.value) }); const bool = (k) => (e) => setF({ ...f, [k]: e.target.checked });
  return <Card title="Attendance and leave policy"><div className="form">
    <Field label="Working days" full><div className="row">{DAYS.map((d, i) => <label key={d} className="row small"><input type="checkbox" disabled={ro} checked={f.work_week.includes(i)} onChange={(e) => setF({ ...f, work_week: e.target.checked ? [...f.work_week, i].sort() : f.work_week.filter((x) => x !== i) })} />{d}</label>)}</div></Field>
    <Field label="Shift starts"><Input type="time" disabled={ro} value={f.shift_start} onChange={(e) => setF({ ...f, shift_start: e.target.value })} /></Field>
    <Field label="Shift ends"><Input type="time" disabled={ro} value={f.shift_end} onChange={(e) => setF({ ...f, shift_end: e.target.value })} /></Field>
    <Field label="Grace for late (minutes)"><Input type="number" disabled={ro} value={f.grace_minutes} onChange={num('grace_minutes')} /></Field>
    <Field label="Full day needs (minutes)"><Input type="number" disabled={ro} value={f.full_day_minutes} onChange={num('full_day_minutes')} /></Field>
    <Field label="Half day needs (minutes)"><Input type="number" disabled={ro} value={f.half_day_minutes} onChange={num('half_day_minutes')} /></Field>
    <Field label="Leave approved by"><Select placeholder={false} disabled={ro} value={f.leave_approver} onChange={(e) => setF({ ...f, leave_approver: e.target.value })} options={[{ value: 'manager', label: 'Reporting manager' }, { value: 'hr', label: 'HR' }]} /></Field>
    <Field label="Notice period (days)"><Input type="number" disabled={ro} value={f.notice_days} onChange={num('notice_days')} /></Field>
    <Field label="Probation (months)"><Input type="number" disabled={ro} value={f.probation_months} onChange={num('probation_months')} /></Field>
    <label className="check full"><input type="checkbox" disabled={ro} checked={f.require_location} onChange={bool('require_location')} /> Capture location when checking in from home on the mobile app</label>
    <label className="check full"><input type="checkbox" disabled={ro} checked={f.absent_as_lop} onChange={bool('absent_as_lop')} /> A working day with no attendance or leave is loss of pay</label>
    <SaveBar ro={ro} busy={busy} onSave={async () => { if (await run(() => api.put('/settings/policy', f), 'Policy saved')) onDone(); }} />
  </div></Card>;
}

function Payroll({ p, onDone, ro }) {
  const [f, setF] = useState(JSON.parse(JSON.stringify(p))); const [run, busy] = useAction();
  const setIn = (path, v) => { const n = JSON.parse(JSON.stringify(f)); const ks = path.split('.'); let o = n; for (const k of ks.slice(0, -1)) o = o[k]; o[ks.at(-1)] = v; setF(n); };
  const N = (path, label, hint) => <Field label={label} hint={hint}><Input type="number" step="any" disabled={ro} value={path.split('.').reduce((o, k) => o[k], f)} onChange={(e) => setIn(path, Number(e.target.value))} /></Field>;
  const B = (path, label) => <label className="check full"><input type="checkbox" disabled={ro} checked={!!path.split('.').reduce((o, k) => o[k], f)} onChange={(e) => setIn(path, e.target.checked)} /> {label}</label>;
  return <div className="stack">
    <div className="note">These are company wide defaults. To give one person a different CTC, basic, HRA or allowances, open Settings, Salary packages, or People, open the person, Salary package.</div>
    <div className="note">These rates are starting points for FY 2025-26 under the new tax regime and Karnataka professional tax. Ask your accountant to confirm every figure before you finalise a real payroll, and again each April.</div>
    <Card title="Salary structure"><div className="form">
      {N('basic_pct_of_ctc', 'Basic as % of CTC')}{N('hra_pct_of_basic', 'HRA as % of basic', '50 for metro cities, 40 otherwise')}
      <Field label="Loss of pay divisor"><Select placeholder={false} disabled={ro} value={String(f.lop_divisor)} onChange={(e) => setIn('lop_divisor', e.target.value === '30' ? 30 : 'calendar')} options={[{ value: 'calendar', label: 'Days in the month' }, { value: '30', label: 'Fixed 30 days' }]} /></Field>
      {N('leave_encash_divisor', 'Leave encashment divisor', 'Basic divided by this, per day')}
      {B('ctc_includes_employer_pf', 'CTC includes employer PF')}{B('ctc_includes_gratuity', 'CTC includes gratuity provision (4.81% of basic)')}
    </div></Card>
    <Card title="Provident fund"><div className="form">{B('pf.enabled', 'Deduct PF')}{N('pf.employee_rate', 'Employee %')}{N('pf.employer_rate', 'Employer %')}{N('pf.wage_ceiling', 'Wage ceiling (₹)')}{B('pf.restrict_to_ceiling', 'Calculate PF only up to the ceiling')}</div></Card>
    <Card title="ESI"><div className="form">{B('esi.enabled', 'Deduct ESI')}{N('esi.employee_rate', 'Employee %')}{N('esi.employer_rate', 'Employer %')}{N('esi.wage_ceiling', 'Gross ceiling (₹ a month)')}</div></Card>
    <Card title={`Professional tax (${f.pt.state})`}><div className="form">{B('pt.enabled', 'Deduct professional tax')}
      <Field label="State"><Input disabled={ro} value={f.pt.state} onChange={(e) => setIn('pt.state', e.target.value)} /></Field>{N('pt.february_amount', 'February amount (₹)')}
      <Field label="Slabs: monthly gross from ₹ → tax ₹" full>{f.pt.slabs.map((s, i) => <div key={i} className="row" style={{ marginBottom: 6 }}><Input type="number" disabled={ro} value={s.min} onChange={(e) => setIn('pt.slabs', f.pt.slabs.map((x, j) => (j === i ? { ...x, min: Number(e.target.value) } : x)))} style={{ maxWidth: 140 }} /><Input type="number" disabled={ro} value={s.amount} onChange={(e) => setIn('pt.slabs', f.pt.slabs.map((x, j) => (j === i ? { ...x, amount: Number(e.target.value) } : x)))} style={{ maxWidth: 120 }} />{!ro && <Btn size="sm" kind="ghost" icon="x" onClick={() => setIn('pt.slabs', f.pt.slabs.filter((_, j) => j !== i))} />}</div>)}{!ro && <Btn size="sm" icon="plus" onClick={() => setIn('pt.slabs', [...f.pt.slabs, { min: 0, amount: 0 }])}>Add slab</Btn>}</Field>
    </div></Card>
    <Card title="Income tax (TDS)"><div className="form">{B('tds.enabled', 'Deduct TDS')}
      <Field label="Default regime"><Select placeholder={false} disabled={ro} value={f.tds.default_regime} onChange={(e) => setIn('tds.default_regime', e.target.value)} options={[{ value: 'new', label: 'New regime' }, { value: 'old', label: 'Old regime' }]} /></Field>
      {N('tds.cess_pct', 'Health and education cess %')}{N('tds.new.standard_deduction', 'New regime standard deduction (₹)')}{N('tds.new.rebate_limit', 'New regime 87A rebate up to taxable (₹)')}{N('tds.old.standard_deduction', 'Old regime standard deduction (₹)')}
      <div className="full small muted">New regime slabs: {f.tds.new.slabs.map(([u, r]) => `${r}% up to ${u ? '₹' + u.toLocaleString('en-IN') : 'above'}`).join(', ')}.</div>
    </div></Card>
    <Card title="Gratuity"><div className="form">{N('gratuity.min_years', 'Minimum years of service')}{N('gratuity.days_per_year', 'Days of basic per year')}{N('gratuity.divisor', 'Divisor')}{N('gratuity.cap', 'Cap (₹)')}</div></Card>
    {!ro && <div className="row" style={{ justifyContent: 'flex-end' }}><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.put('/settings/payroll', f), 'Payroll settings saved')) onDone(); }}>Save payroll settings</Btn></div>}
  </div>;
}

const COLS = {
  departments: [['name', 'Name']], designations: [['name', 'Name'], ['level', 'Level', 'number']],
  locations: [['name', 'Name'], ['address', 'Address']],
  leave_types: [['code', 'Code'], ['name', 'Name'], ['annual_quota', 'Days a year', 'number'], ['accrual', 'Credited', 'accrual'], ['carry_forward_max', 'Carry forward up to', 'number'], ['paid', 'Paid', 'bool'], ['encashable', 'Encashable at exit', 'bool'], ['allow_half_day', 'Half day allowed', 'bool'], ['gender', 'Only for', 'gender'], ['color', 'Colour', 'color']],
};
function ListAdmin({ kind }) {
  const { reloadMeta } = useApp(); const { data, reload } = useApi(`/settings/${kind}`); const [edit, setEdit] = useState(null); const [run] = useAction(); const cols = COLS[kind];
  const rows = (data || []).filter((r) => kind !== 'leave_types' || r.active !== false);
  return <Card flush title={null} actions={null}>
    <div className="row" style={{ padding: '14px 18px 0' }}><span className="sp" /><Btn kind="primary" size="sm" icon="plus" onClick={() => setEdit({})}>Add</Btn></div>
    {!data ? <Loading /> : rows.length === 0 ? <Empty>Nothing added yet</Empty> : <div className="scroll"><table className="t stack"><thead><tr>{cols.slice(0, 5).map(([k, l]) => <th key={k}>{l}</th>)}<th /></tr></thead><tbody>
      {rows.map((r) => <tr key={r.id}>{cols.slice(0, 5).map(([k, , t]) => <td key={k}>{t === 'bool' ? (r[k] ? 'Yes' : 'No') : t === 'accrual' ? ({ annual: 'Yearly', monthly: 'Monthly', none: 'Not credited' }[r[k]] || r[k]) : r[k] ?? ''}</td>)}
        <td className="right nowrap"><Btn size="sm" onClick={() => setEdit(r)}>Edit</Btn><Btn size="sm" kind="ghost" icon="x" aria-label="Remove" onClick={async () => { if (await run(() => api.del(`/settings/${kind}/${r.id}`), kind === 'leave_types' ? 'Leave type switched off' : 'Removed')) { reload(); reloadMeta(); } }} /></td></tr>)}
    </tbody></table></div>}
    {kind === 'locations' && <div className="small muted" style={{ padding: '0 18px 14px' }}>Everyone works from home. Locations are only the city shown on letters, for example Bengaluru.</div>}
    {edit && <ItemModal kind={kind} item={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); reloadMeta(); }} />}
  </Card>;
}

function ItemModal({ kind, item, onClose, onDone }) {
  const cols = COLS[kind]; const [f, setF] = useState({ ...(kind === 'leave_types' ? { accrual: 'annual', paid: true, allow_half_day: true, color: '#2f7de1', annual_quota: 0, carry_forward_max: 0 } : {}), ...item }); const [run, busy] = useAction();
  const save = async () => { const body = Object.fromEntries(cols.map(([k, , t]) => [k, t === 'number' ? (f[k] === '' || f[k] == null ? null : Number(f[k])) : t === 'gender' ? (f[k] || null) : f[k]])); if (await run(() => (item.id ? api.put(`/settings/${kind}/${item.id}`, body) : api.post(`/settings/${kind}`, body)), 'Saved')) onDone(); };
  return <Modal title={item.id ? 'Edit' : 'Add'} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !f.name} onClick={save}>Save</Btn></>}>
    <div className="form">{cols.map(([k, l, t]) => t === 'bool' ? <label key={k} className="check full"><input type="checkbox" checked={!!f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} /> {l}</label>
      : t === 'accrual' ? <Field key={k} label={l}><Select placeholder={false} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} options={[{ value: 'annual', label: 'All at the start of the year' }, { value: 'monthly', label: 'Monthly' }, { value: 'none', label: 'Not credited' }]} /></Field>
      : t === 'gender' ? <Field key={k} label={l}><Select placeholder="Everyone" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} options={[{ value: 'female', label: 'Women' }, { value: 'male', label: 'Men' }]} /></Field>
      : <Field key={k} label={l}><Input type={t === 'color' ? 'color' : t || 'text'} step="any" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}
    </div>
  </Modal>;
}

function Users() {
  const { isAdmin, me } = useApp(); const { data, reload } = useApi('/users'); const [run] = useAction(); const [add, setAdd] = useState(false); const [res, setRes] = useState(null);
  return <Card flush>
    {isAdmin && <div className="row" style={{ padding: '14px 18px 0' }}><span className="small muted">Employee logins are created from each employee's Login tab.</span><span className="sp" /><Btn size="sm" kind="primary" icon="plus" onClick={() => setAdd(true)}>Add HR or admin login</Btn></div>}
    {!data ? <Loading /> : <div className="scroll"><table className="t stack"><thead><tr><th>Login</th><th>Employee</th><th>Role</th><th>Last sign in</th><th>Status</th></tr></thead><tbody>
      {data.map((u) => <tr key={u.id}><td>{u.email}</td><td>{u.employee_name}</td>
        <td>{isAdmin && u.id !== me.user.id ? <Select placeholder={false} value={u.role} onChange={async (e) => { if (await run(() => api.put(`/users/${u.id}`, { role: e.target.value }), 'Role changed')) reload(); }} options={Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }))} /> : ROLE_LABEL[u.role]}</td>
        <td>{u.last_login ? fmtDate(u.last_login) : 'Never'}</td>
        <td>{isAdmin && u.id !== me.user.id ? <Btn size="sm" onClick={async () => { if (await run(() => api.put(`/users/${u.id}`, { active: !u.active }), u.active ? 'Login switched off' : 'Login switched on')) reload(); }}>{u.active ? 'Switch off' : 'Switch on'}</Btn> : <Badge s={u.active ? 'active' : 'cancelled'}>{u.active ? 'Active' : 'Off'}</Badge>}</td></tr>)}
    </tbody></table></div>}
    {add && <AddUser onClose={() => setAdd(false)} onDone={(r) => { setAdd(false); setRes(r); reload(); }} />}
    {res && <LoginResult login={res} onClose={() => setRes(null)} />}
  </Card>;
}

function AddUser({ onClose, onDone }) {
  const [f, setF] = useState({ email: '', role: 'hr' }); const [run, busy] = useAction();
  return <Modal title="Add login" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !f.email} onClick={async () => { const r = await run(() => api.post('/users', f)); if (r) onDone(r); }}>Create</Btn></>}>
    <div className="form"><Field label="Email" full><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Role" full><Select placeholder={false} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} options={[{ value: 'hr', label: 'HR' }, { value: 'admin', label: 'Admin' }]} /></Field></div>
  </Modal>;
}

function Audit() {
  const { data } = useApi('/audit');
  return <Card flush>{!data ? <Loading /> : data.length === 0 ? <Empty>No activity yet</Empty> : <div className="scroll"><table className="t stack"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>
    {data.map((a) => <tr key={a.id}><td className="nowrap">{new Date(a.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</td><td>{a.user_email || 'System'}</td><td>{a.action.replace(/_/g, ' ')} {a.entity.replace(/_/g, ' ')}</td><td className="small">{a.detail}</td></tr>)}
  </tbody></table></div>}</Card>;
}
