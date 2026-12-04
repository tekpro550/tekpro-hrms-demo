import React, { useState } from 'react';
import { api, download } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, useApi, useAction, Modal, Field, Select, Input, Loading, Empty, ErrorBox, DocView, fmtDate } from '../ui.jsx';

export function LetterModal({ id, onClose }) {
  const { data, error } = useApi(`/letters/${id}`); const [run, busy] = useAction();
  return <Modal wide title={data?.title || 'Letter'} onClose={onClose}
    footer={<><Btn onClick={onClose}>Close</Btn><Btn kind="primary" icon="download" disabled={busy || !data} onClick={() => run(() => download(`/letters/${id}/pdf`), 'Letter saved')}>Download PDF</Btn></>}>
    <ErrorBox>{error}</ErrorBox>{!data && !error ? <Loading /> : data && <DocView doc={data.doc} />}
  </Modal>;
}

export default function Letters() {
  const { me, meta } = useApp(); const { data, error } = useApi('/letters'); const [open, setOpen] = useState(null); const [ask, setAsk] = useState(false);
  const [f, setF] = useState({ type: 'salary_certificate', purpose: '' }); const [run, busy] = useAction();
  if (!me.employee) return <Empty>No employee profile is linked to this login.</Empty>;
  return <div className="stack" style={{ gap: 16 }}>
    <div className="row"><h1 style={{ flex: 1 }}>My letters</h1><Btn kind="primary" icon="plus" onClick={() => setAsk(true)}>Request a letter</Btn></div>
    <ErrorBox>{error}</ErrorBox>
    <Card flush>{!data ? <Loading /> : data.length === 0 ? <Empty>Letters HR issues to you appear here</Empty> : data.map((l) => <div key={l.id} className="list-item" style={{ padding: '12px 18px' }}>
      <div style={{ flex: 1 }}><b>{l.title}</b><div className="small muted">{l.ref_no} · {fmtDate(l.issued_on)}</div></div>
      <Btn size="sm" icon="eye" onClick={() => setOpen(l.id)}>View</Btn>
      <Btn size="sm" kind="ghost" icon="download" aria-label="Download PDF" onClick={() => run(() => download(`/letters/${l.id}/pdf`), 'Letter saved')} />
    </div>)}</Card>
    {open && <LetterModal id={open} onClose={() => setOpen(null)} />}
    {ask && <Modal title="Request a letter" onClose={() => setAsk(false)} footer={<><Btn onClick={() => setAsk(false)}>Cancel</Btn><Btn kind="primary" disabled={busy} onClick={async () => { if (await run(() => api.post('/letters/request', f), 'HR has your request')) setAsk(false); }}>Send request</Btn></>}>
      <div className="form">
        <Field label="Letter" full><Select placeholder={false} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} options={['salary_certificate', 'experience', 'appointment'].map((k) => ({ value: k, label: meta.letter_types[k] }))} /></Field>
        <Field label="Purpose" full hint="For example a bank loan or a visa application"><Input value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} /></Field>
      </div>
    </Modal>}
  </div>;
}
