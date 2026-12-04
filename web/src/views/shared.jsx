import React, { useRef, useState } from 'react';
import { api, download, fileToBase64 } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, Badge, useAction, Field, Select, Empty, fmtDate, Input, Modal } from '../ui.jsx';

export const DOC_TYPES = [['pan', 'PAN card'], ['aadhaar', 'Aadhaar (masked)'], ['photo', 'Photo'], ['education', 'Education certificate'], ['relieving', 'Previous relieving letter'], ['payslip', 'Previous payslip'], ['address', 'Address proof'], ['other', 'Other']];
const DOC_LABEL = Object.fromEntries(DOC_TYPES);
const kb = (n) => n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export function DocumentsCard({ employeeId, docs, onChange }) {
  const { isHR } = useApp(); const [type, setType] = useState('pan'); const ref = useRef(); const [run, busy] = useAction();
  const upload = async (f) => { if (!f) return; if (f.size > 5 * 1024 * 1024) return run(async () => { throw new Error('Files must be 5 MB or smaller'); });
    if (await run(async () => api.post(`/employees/${employeeId}/documents`, { name: f.name, mime: f.type, doc_type: type, data: await fileToBase64(f) }), 'Uploaded')) onChange(); ref.current.value = ''; };
  return <Card title="Documents">
    <div className="row" style={{ marginBottom: 10 }}>
      <Select placeholder={false} value={type} onChange={(e) => setType(e.target.value)} options={DOC_TYPES.map(([value, label]) => ({ value, label }))} style={{ maxWidth: 240 }} />
      <input ref={ref} type="file" accept="image/*,application/pdf" hidden onChange={(e) => upload(e.target.files[0])} />
      <Btn icon="upload" disabled={busy} onClick={() => ref.current.click()}>{busy ? 'Uploading…' : 'Upload'}</Btn>
    </div>
    <div className="small muted" style={{ marginBottom: 8 }}>PDF or image, up to 5 MB. Mask the first 8 digits of Aadhaar before uploading.</div>
    {docs.length === 0 ? <Empty>No documents yet</Empty> : docs.map((d) => <div key={d.id} className="list-item">
      <div style={{ flex: 1, minWidth: 0 }}><b>{DOC_LABEL[d.doc_type] || d.doc_type}</b><div className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.name} · {kb(d.size)} · {fmtDate(d.created_at)}</div></div>
      {d.verified ? <Badge s="approved">Verified</Badge> : <Badge s="pending">Not verified</Badge>}
      <Btn size="sm" kind="ghost" icon="download" aria-label="Download" onClick={() => run(() => download(`/documents/${d.id}/file`))} />
      {isHR && <Btn size="sm" onClick={async () => { if (await run(() => api.put(`/documents/${d.id}/verify`, { verified: !d.verified }))) onChange(); }}>{d.verified ? 'Unverify' : 'Verify'}</Btn>}
      {(isHR || !d.verified) && <Btn size="sm" kind="ghost" icon="x" aria-label="Delete" onClick={async () => { if (confirmDelete(d.name) && await run(() => api.del(`/documents/${d.id}`), 'Deleted')) onChange(); }} />}
    </div>)}
  </Card>;
}
const confirmDelete = (name) => { try { return window.confirm(`Delete ${name}?`); } catch { return true; } };

const OWNER = { hr: 'HR', employee: 'Employee', it: 'IT', manager: 'Manager', finance: 'Finance' };
export function TaskList({ tasks, employeeId, onChange, canTick, addable }) {
  const [run] = useAction(); const [add, setAdd] = useState(false); const [f, setF] = useState({ title: '', owner: 'hr', due_date: '' });
  const done = tasks.filter((t) => t.done).length;
  return <Card title={`Onboarding checklist (${done}/${tasks.length})`} actions={addable && <Btn size="sm" icon="plus" onClick={() => setAdd(true)}>Add task</Btn>}>
    {tasks.length > 0 && <div className="bar" style={{ marginBottom: 10 }}><i style={{ width: `${Math.round(done / tasks.length * 100)}%` }} /></div>}
    {tasks.length === 0 ? <Empty>No onboarding tasks</Empty> : tasks.map((t) => <label key={t.id} className="check">
      <input type="checkbox" checked={!!t.done} disabled={!canTick(t)} onChange={async (e) => { if (await run(() => api.put(`/onboarding-tasks/${t.id}`, { done: e.target.checked }))) onChange(); }} />
      <span style={{ flex: 1, textDecoration: t.done ? 'line-through' : undefined }}>{t.title}</span>
      <span className="small muted nowrap">{OWNER[t.owner] || t.owner}{!t.done && t.due_date ? ` · due ${fmtDate(t.due_date)}` : ''}</span>
    </label>)}
    {add && <Modal title="Add onboarding task" onClose={() => setAdd(false)} footer={<><Btn onClick={() => setAdd(false)}>Cancel</Btn><Btn kind="primary" onClick={async () => { if (await run(() => api.post(`/employees/${employeeId}/onboarding-tasks`, f), 'Task added')) { setAdd(false); onChange(); } }}>Add</Btn></>}>
      <div className="form"><Field label="Task" full><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Owner"><Select placeholder={false} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} options={Object.entries(OWNER).map(([value, label]) => ({ value, label }))} /></Field>
        <Field label="Due"><Input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field></div>
    </Modal>}
  </Card>;
}

export function SalaryTable({ structure }) {
  if (!structure) return <div className="muted">No salary set</div>;
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  return <div className="scroll"><table className="t"><thead><tr><th>Component</th><th className="right">Monthly</th><th className="right">Yearly</th></tr></thead><tbody>
    {structure.earnings.map((e) => <tr key={e.code}><td>{e.label}</td><td className="right">{inr(e.amount)}</td><td className="right">{inr(e.amount * 12)}</td></tr>)}
    <tr style={{ fontWeight: 700 }}><td>Gross salary</td><td className="right">{inr(structure.gross)}</td><td className="right">{inr(structure.gross * 12)}</td></tr>
    {structure.employer.pf > 0 && <tr><td>Employer PF</td><td className="right">{inr(structure.employer.pf)}</td><td className="right">{inr(structure.employer.pf * 12)}</td></tr>}
    {structure.employer.esi > 0 && <tr><td>Employer ESI</td><td className="right">{inr(structure.employer.esi)}</td><td className="right">{inr(structure.employer.esi * 12)}</td></tr>}
    {structure.employer.gratuity > 0 && <tr><td>Gratuity provision</td><td className="right">{inr(structure.employer.gratuity)}</td><td className="right">{inr(structure.employer.gratuity * 12)}</td></tr>}
    <tr style={{ fontWeight: 700 }}><td>Cost to company</td><td className="right">{inr(structure.ctc_monthly)}</td><td className="right">{inr(structure.ctc_monthly * 12)}</td></tr>
  </tbody></table></div>;
}
