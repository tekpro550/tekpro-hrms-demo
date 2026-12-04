import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useApi, useAction, Field, Input, Select, Loading, Empty, Modal, fmtDate, inr, ROLE_LABEL } from '../ui.jsx';
import { SalaryTable } from './shared.jsx';
import { CreateLogin } from './Employees.jsx';

export const CHANGE_KINDS = [
  ['correction', 'Edit package only (no letter)'],
  ['increment', 'Yearly increment (with letter)'],
  ['annual_raise', 'Annual raise (with letter)'],
  ['promotion', 'Promotion (new designation, with letter)'],
];
export const KIND_LABEL = { correction: 'Package update', increment: 'Yearly increment', annual_raise: 'Annual raise', promotion: 'Promotion', undefined: '' };

// One screen to set an individual's package: CTC, basic %, HRA %, fixed allowances, and the kind of change.
export function SalaryPackageModal({ e, onClose, onDone, kind: startKind = 'correction' }) {
  const { me, meta } = useApp(); const [run, busy] = useAction();
  const o = e.salary_overrides || {};
  const [f, setF] = useState({ kind: startKind, ctc_annual: e.ctc_annual || '', effective_from: me.today.slice(0, 7) + '-01', designation_id: '', issue_letter: true,
    basic: o.basic_pct_of_ctc ?? '', hra: o.hra_pct_of_basic ?? '', allowances: (o.allowances || []).map((a) => ({ ...a })) });
  const [prev, setPrev] = useState(null);
  const set = (k) => (x) => setF({ ...f, [k]: x.target.value });
  const overrides = () => ({ basic_pct_of_ctc: f.basic === '' ? undefined : Number(f.basic), hra_pct_of_basic: f.hra === '' ? undefined : Number(f.hra), allowances: f.allowances.filter((a) => a.label && Number(a.amount) > 0).map((a) => ({ label: a.label, amount: Number(a.amount) })) });
  useEffect(() => {
    let off = false; if (!(Number(f.ctc_annual) > 0)) { setPrev(null); return; }
    const t = setTimeout(() => api.post('/salary/preview', { ctc: Number(f.ctc_annual), salary_overrides: overrides() }).then((d) => !off && setPrev(d)).catch(() => {}), 250);
    return () => { off = true; clearTimeout(t); };
  }, [f.ctc_annual, f.basic, f.hra, JSON.stringify(f.allowances)]); // eslint-disable-line
  const pct = e.ctc_annual && Number(f.ctc_annual) ? ((Number(f.ctc_annual) - e.ctc_annual) / e.ctc_annual * 100).toFixed(1) : null;
  const withLetter = f.kind !== 'correction';
  const save = async () => {
    const r = await run(() => api.post(`/employees/${e.id}/salary`, { kind: f.kind, ctc_annual: Number(f.ctc_annual), effective_from: f.effective_from, designation_id: f.kind === 'promotion' ? f.designation_id : undefined, issue_letter: withLetter && f.issue_letter, salary_overrides: overrides() }),
      withLetter && f.issue_letter ? 'Saved and letter issued' : 'Salary package saved');
    if (r) onDone(r);
  };
  const setA = (i, k, v) => setF({ ...f, allowances: f.allowances.map((a, j) => (j === i ? { ...a, [k]: v } : a)) });
  return <Modal wide title={`Salary package for ${e.full_name}`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy || !(Number(f.ctc_annual) > 0) || (f.kind === 'promotion' && !f.designation_id)} onClick={save}>{withLetter && f.issue_letter ? 'Save and issue letter' : 'Save package'}</Btn></>}>
    <div className="form">
      <Field label="What is this change?" full><Select placeholder={false} value={f.kind} onChange={set('kind')} options={CHANGE_KINDS.map(([value, label]) => ({ value, label }))} /></Field>
      <Field label="Annual CTC (₹)" hint={pct !== null && Number(pct) !== 0 ? `${pct > 0 ? '+' : ''}${pct}% on ${inr(e.ctc_annual)}` : `Now ${inr(e.ctc_annual)}`}><Input type="number" min="0" value={f.ctc_annual} onChange={set('ctc_annual')} /></Field>
      <Field label="Effective from"><Input type="date" value={f.effective_from} onChange={set('effective_from')} /></Field>
      {f.kind === 'promotion' && <Field label="New designation" hint={`Now ${e.designation_name || 'not set'}`} full><Select value={f.designation_id} onChange={set('designation_id')} placeholder="Choose" options={meta.designations.filter((d) => d.id !== e.designation_id).map((d) => ({ value: d.id, label: d.name }))} /></Field>}
      <Field label="Basic as % of CTC" hint="Leave blank to use the company default"><Input type="number" step="any" value={f.basic} onChange={set('basic')} placeholder="Company default" /></Field>
      <Field label="HRA as % of basic" hint="Leave blank to use the company default"><Input type="number" step="any" value={f.hra} onChange={set('hra')} placeholder="Company default" /></Field>
      <Field label="Fixed monthly allowances (taken out of special allowance)" full>
        {f.allowances.map((a, i) => <div key={i} className="row" style={{ marginBottom: 6 }}><Input value={a.label} placeholder="For example Internet allowance" onChange={(x) => setA(i, 'label', x.target.value)} /><Input type="number" min="0" value={a.amount} placeholder="₹ a month" onChange={(x) => setA(i, 'amount', x.target.value)} style={{ maxWidth: 140 }} /><Btn size="sm" kind="ghost" icon="x" aria-label="Remove allowance" onClick={() => setF({ ...f, allowances: f.allowances.filter((_, j) => j !== i) })} /></div>)}
        <Btn size="sm" icon="plus" onClick={() => setF({ ...f, allowances: [...f.allowances, { label: '', amount: '' }] })}>Add allowance</Btn>
      </Field>
      {withLetter && <label className="check full"><input type="checkbox" checked={f.issue_letter} onChange={(x) => setF({ ...f, issue_letter: x.target.checked })} /> Issue the {KIND_LABEL[f.kind].toLowerCase()} letter now and share it with {e.first_name}</label>}
    </div>
    <div style={{ marginTop: 14 }}>{prev ? <SalaryTable structure={prev} /> : <span className="muted small">Enter a CTC to see the break up</span>}</div>
    <div className="small muted" style={{ marginTop: 8 }}>Payroll uses this package from the next run you calculate. Letter wording can be changed in HR letters, Templates.</div>
  </Modal>;
}

// Settings > Salary packages: everyone's package in one list, each opens the same editor.
export function SalaryPackages() {
  const { data, reload } = useApi('/salary/packages'); const emps = useApi('/employees'); const [edit, setEdit] = useState(null); const [q, setQ] = useState('');
  const rows = (data || []).filter((r) => !q || r.full_name.toLowerCase().includes(q.toLowerCase()));
  const open = (r) => { const e = (emps.data || []).find((x) => x.id === r.id); setEdit({ ...r, ...(e || {}), full_name: r.full_name }); };
  return <Card flush>
    <div className="row" style={{ padding: '14px 18px 0' }}><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" style={{ maxWidth: 260 }} /><span className="sp" /><span className="small muted">Each person can have their own CTC, basic %, HRA % and allowances.</span></div>
    {!data ? <Loading /> : rows.length === 0 ? <Empty>No employees</Empty> : <div className="scroll"><table className="t stack"><thead><tr><th>Employee</th><th>Designation</th><th className="right">Annual CTC</th><th className="right">Gross a month</th><th>Package</th><th>Last revised</th><th /></tr></thead><tbody>
      {rows.map((r) => <tr key={r.id}><td><b>{r.full_name}</b><div className="small muted">{r.emp_code}</div></td><td>{r.designation_name}</td><td className="right">{inr(r.ctc_annual)}</td><td className="right">{inr(r.gross_monthly)}</td>
        <td>{r.custom ? <Badge s="approved">Custom</Badge> : <span className="small muted">Company default</span>}</td><td>{r.last_revised ? fmtDate(r.last_revised) : ''}</td>
        <td className="right"><Btn size="sm" kind="primary" disabled={!emps.data} onClick={() => open(r)}>Edit package</Btn></td></tr>)}
    </tbody></table></div>}
    {edit && <SalaryPackageModal e={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); emps.reload(); }} />}
  </Card>;
}

// Settings > Roles and reporting: who has which role and who reports to whom.
export function RolesReporting() {
  const { isAdmin, me, reloadMeta } = useApp(); const { data, reload } = useApi('/people/roles'); const [run] = useAction();
  const [team, setTeam] = useState(null); const [login, setLogin] = useState(null); const [q, setQ] = useState('');
  const refresh = () => { reload(); reloadMeta(); };
  const rows = (data || []).filter((r) => !q || r.full_name.toLowerCase().includes(q.toLowerCase()));
  const roleOpts = Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }));
  return <Card flush>
    <div className="row" style={{ padding: '14px 18px 0' }}><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name" style={{ maxWidth: 260 }} /><span className="sp" />
      <span className="small muted">{isAdmin ? 'Set each person’s role and manager here. Use Reportees to add or remove a manager’s team.' : 'Only an admin can change roles. HR can change who reports to whom.'}</span></div>
    {!data ? <Loading /> : <div className="scroll"><table className="t stack"><thead><tr><th>Employee</th><th>Role</th><th>Reports to</th><th>Team</th><th /></tr></thead><tbody>
      {rows.map((r) => <tr key={r.id}>
        <td><b>{r.full_name}</b><div className="small muted">{r.designation_name}</div></td>
        <td>{!r.user_id ? <Btn size="sm" disabled={!r.email} onClick={() => setLogin(r)}>Create login</Btn>
          : isAdmin && r.user_id !== me.user.id ? <Select aria-label={`Role for ${r.full_name}`} placeholder={false} value={r.role} onChange={async (e) => { if (await run(() => api.put(`/users/${r.user_id}`, { role: e.target.value }), 'Role changed')) refresh(); }} options={roleOpts} />
          : ROLE_LABEL[r.role]}</td>
        <td><Select aria-label={`Manager for ${r.full_name}`} placeholder="No manager" value={r.manager_id || ''} onChange={async (e) => { if (await run(() => api.put(`/employees/${r.id}`, { manager_id: e.target.value || null }), 'Manager changed')) refresh(); }} options={data.filter((x) => x.id !== r.id).map((x) => ({ value: x.id, label: x.full_name }))} /></td>
        <td className="small">{r.reportees.length ? `${r.reportees.length}: ${r.reportees.map((x) => x.full_name.split(' ')[0]).join(', ')}` : <span className="muted">None</span>}</td>
        <td className="right"><Btn size="sm" onClick={() => setTeam(r)}>Reportees</Btn></td>
      </tr>)}
    </tbody></table></div>}
    {team && <ReporteesModal mgr={team} people={data} onClose={() => setTeam(null)} onDone={() => { setTeam(null); refresh(); }} />}
    {login && <CreateLogin e={login} isAdmin={isAdmin} onClose={() => setLogin(null)} onDone={refresh} />}
  </Card>;
}

function ReporteesModal({ mgr, people, onClose, onDone }) {
  const [sel, setSel] = useState(new Set(mgr.reportees.map((x) => x.id))); const [run, busy] = useAction(); const [q, setQ] = useState('');
  const list = people.filter((p) => p.id !== mgr.id && (!q || p.full_name.toLowerCase().includes(q.toLowerCase())));
  const toggle = (id) => { const n = new Set(sel); n.has(id) ? n.delete(id) : n.add(id); setSel(n); };
  return <Modal title={`Who reports to ${mgr.full_name}?`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.post(`/people/${mgr.id}/reportees`, { employee_ids: [...sel] }), 'Team saved')) onDone(); }}>Save team</Btn></>}>
    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" style={{ marginBottom: 10 }} />
    <div style={{ maxHeight: 340, overflow: 'auto' }}>{list.map((p) => <label key={p.id} className="check"><input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} />
      <span style={{ flex: 1 }}>{p.full_name} <span className="small muted">{p.designation_name}</span></span>
      <span className="small muted">{p.manager_id && p.manager_id !== mgr.id ? `now under ${p.manager_name.split(' ')[0]}` : ''}</span></label>)}</div>
    <div className="small muted" style={{ marginTop: 8 }}>{sel.size} selected. People you untick move up to {mgr.manager_name || 'no manager'}. {mgr.role === 'employee' && sel.size ? `${mgr.full_name.split(' ')[0]} will get the Manager role so they can approve leave.` : ''}</div>
  </Modal>;
}
