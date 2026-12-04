import React, { useEffect, useState } from 'react';
import { api, download } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, useApi, useAction, Field, Input, Select, Text, Loading, Empty, Tabs, Modal, DocView, fmtDate } from '../ui.jsx';
import { LetterModal } from './Letters.jsx';

const VARS = ['full_name', 'first_name', 'emp_code', 'designation', 'department', 'location', 'date_of_joining', 'confirmation_date', 'probation_end', 'last_working_day', 'resignation_date', 'ctc', 'ctc_words', 'gross_monthly', 'notice_days', 'probation_months', 'shift', 'purpose', 'company.name', 'company.city', 'company.signatory_name', 'company.signatory_title'];

export default function HrLetters() {
  const [tab, setTab] = useState('issue');
  return <div className="stack" style={{ gap: 16 }}>
    <h1>HR letters</h1>
    <Tabs value={tab} onChange={setTab} tabs={[['issue', 'Issue a letter'], ['issued', 'Issued letters'], ['templates', 'Templates']]} />
    {tab === 'issue' && <Issue onIssued={() => setTab('issued')} />}
    {tab === 'issued' && <Issued />}
    {tab === 'templates' && <Templates />}
  </div>;
}

function Issue({ onIssued }) {
  const { meta } = useApp(); const [f, setF] = useState({ type: 'experience', employee_id: '', purpose: '', last_working_day: '' }); const [run, busy] = useAction(); const [open, setOpen] = useState(null);
  const extra = { purpose: f.purpose || undefined, last_working_day: f.last_working_day || undefined };
  const [doc, setDoc] = useState(null);
  useEffect(() => { let off = false; if (!f.employee_id) { setDoc(null); return; } api.post('/letters/preview', { type: f.type, employee_id: f.employee_id, extra }).then((d) => !off && setDoc(d)).catch(() => {}); return () => { off = true; }; }, [f.type, f.employee_id, f.purpose, f.last_working_day]); // eslint-disable-line
  return <div className="grid g2" style={{ alignItems: 'start' }}>
    <Card title="Letter details"><div className="form">
      <Field label="Letter" full><Select placeholder={false} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} options={Object.entries(meta.letter_types).filter(([k]) => k !== 'offer').map(([value, label]) => ({ value, label }))} /></Field>
      <Field label="Employee" full><Select value={f.employee_id} onChange={(e) => setF({ ...f, employee_id: e.target.value })} options={meta.employees.map((e) => ({ value: e.id, label: `${e.full_name} (${e.emp_code})` }))} /></Field>
      {f.type === 'salary_certificate' && <Field label="Purpose" full><Input value={f.purpose} placeholder="official records" onChange={(e) => setF({ ...f, purpose: e.target.value })} /></Field>}
      {['relieving', 'experience'].includes(f.type) && <Field label="Last working day" full hint="Taken from the exit record when left blank"><Input type="date" value={f.last_working_day} onChange={(e) => setF({ ...f, last_working_day: e.target.value })} /></Field>}
      <div className="full small muted">Offer letters are created from Onboarding, for candidates. Exited employees get relieving and experience letters automatically when their exit is completed. Increment, annual raise and promotion letters use the person's latest salary revision, so record the change first in People, the person, Salary package.</div>
      <div className="row full" style={{ justifyContent: 'flex-end' }}><Btn kind="primary" disabled={busy || !f.employee_id} onClick={async () => { const l = await run(() => api.post('/letters', { type: f.type, employee_id: f.employee_id, extra }), 'Letter issued and shared with the employee'); if (l) setOpen(l.id); }}>Issue letter</Btn></div>
    </div></Card>
    <Card title="Preview">{doc ? <DocView doc={doc} /> : <Empty>Choose an employee to preview</Empty>}</Card>
    {open && <LetterModal id={open} onClose={() => { setOpen(null); onIssued(); }} />}
  </div>;
}

function Issued() {
  const { meta } = useApp(); const { data, reload } = useApi('/letters', { scope: 'all' }); const [open, setOpen] = useState(null); const [type, setType] = useState(''); const [run] = useAction();
  const rows = (data || []).filter((l) => !type || l.type === type);
  return <>
    <Select placeholder="All letters" value={type} onChange={(e) => setType(e.target.value)} options={Object.entries(meta.letter_types).map(([value, label]) => ({ value, label }))} style={{ maxWidth: 260 }} />
    <Card flush>{!data ? <Loading /> : rows.length === 0 ? <Empty>No letters</Empty> : rows.map((l) => <div key={l.id} className="list-item" style={{ padding: '10px 18px' }}>
      <div style={{ flex: 1, minWidth: 0 }}><b>{l.title}</b> <span className="small">{l.employee_name}</span><div className="small muted">{l.ref_no} · {fmtDate(l.issued_on)}</div></div>
      <Btn size="sm" icon="eye" onClick={() => setOpen(l.id)}>View</Btn>
      <Btn size="sm" kind="ghost" icon="download" aria-label="Download" onClick={() => run(() => download(`/letters/${l.id}/pdf`), 'Letter saved')} />
      <Btn size="sm" kind="ghost" icon="x" aria-label="Delete" onClick={async () => { if (await run(() => api.del(`/letters/${l.id}`), 'Letter deleted')) reload(); }} />
    </div>)}</Card>
    {open && <LetterModal id={open} onClose={() => setOpen(null)} />}
  </>;
}

function Templates() {
  const { data, reload } = useApi('/letter-templates'); const [edit, setEdit] = useState(null);
  return <>
    <div className="note">Templates use placeholders in double braces, like {'{{full_name}}'}. [[salary_table]] inserts the salary breakup. Have your lawyer review the wording of the offer and appointment letters once.</div>
    <Card flush>{!data ? <Loading /> : data.map((t) => <div key={t.id} className="list-item" style={{ padding: '12px 18px' }}><div style={{ flex: 1 }}><b>{t.name}</b><div className="small muted">{t.title}</div></div><Btn size="sm" onClick={() => setEdit(t)}>Edit</Btn></div>)}</Card>
    {edit && <TemplateEditor t={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); }} />}
  </>;
}

function TemplateEditor({ t, onClose, onDone }) {
  const [f, setF] = useState({ title: t.title, body: t.body }); const [doc, setDoc] = useState(null); const [run, busy] = useAction(); const [view, setView] = useState('edit');
  useEffect(() => { if (view !== 'preview') return; api.post('/letters/preview', { type: t.type, template: { ...t, ...f } }).then(setDoc).catch(() => setDoc(null)); }, [view]); // eslint-disable-line
  return <Modal wide title={t.name} onClose={onClose} footer={<><Btn kind="ghost" onClick={async () => { if (await run(() => api.post(`/letter-templates/${t.id}/reset`), 'Template reset')) onDone(); }}>Reset to default</Btn><span className="sp" /><Btn onClick={onClose}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.put(`/letter-templates/${t.id}`, f), 'Template saved')) onDone(); }}>Save</Btn></>}>
    <Tabs value={view} onChange={setView} tabs={[['edit', 'Edit'], ['preview', 'Preview']]} />
    {view === 'edit' ? <div className="form" style={{ marginTop: 12 }}>
      <Field label="Title" full><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <Field label="Body" full><Text rows={16} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} style={{ fontFamily: 'ui-monospace, monospace', fontSize: 13 }} /></Field>
      <div className="full small muted">Placeholders: {VARS.map((v) => <code key={v} style={{ marginRight: 6 }}>{`{{${v}}}`}</code>)}</div>
    </div> : <div style={{ marginTop: 12 }}>{doc ? <DocView doc={doc} /> : <Loading />}</div>}
  </Modal>;
}
