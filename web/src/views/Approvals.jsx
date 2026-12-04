import React, { useState } from 'react';
import { api } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, useApi, useAction, Modal, Field, Input, Text, Loading, Empty, ErrorBox, Avatar, fmtDate } from '../ui.jsx';

const PATH = { leave: (id) => `/leave/requests/${id}/decision`, regularizations: (id) => `/regularizations/${id}/decision`, exit: (id) => `/exits/${id}/decision` };
const KIND = { leave: 'Leave', regularizations: 'Attendance correction', exit: 'Resignation' };
const showDates = (s) => s.replace(/\d{4}-\d{2}-\d{2}/g, (d) => fmtDate(d));

function Decide({ item, approve, onClose, onDone }) {
  const [comment, setComment] = useState(''); const [lwd, setLwd] = useState(item.kind === 'exit' ? (item.dates.match(/\d{4}-\d{2}-\d{2}/) || [''])[0] : ''); const [waive, setWaive] = useState(false); const [run, busy] = useAction();
  const go = async () => { const body = { approve, comment, ...(item.kind === 'exit' && approve ? { last_working_day: lwd, notice_waived: waive } : {}) }; if (await run(() => api.post(PATH[item.kind](item.id), body), approve ? 'Approved' : 'Declined')) onDone(); };
  return <Modal title={`${approve ? 'Approve' : 'Decline'} ${KIND[item.kind].toLowerCase()} for ${item.employee.full_name}`} onClose={onClose}
    footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind={approve ? 'primary' : 'danger'} disabled={busy || (!approve && !comment)} onClick={go}>{approve ? 'Approve' : 'Decline'}</Btn></>}>
    <div className="form">
      {item.kind === 'exit' && approve && <><Field label="Last working day"><Input type="date" value={lwd} onChange={(e) => setLwd(e.target.value)} /></Field>
        <label className="check full"><input type="checkbox" checked={waive} onChange={(e) => setWaive(e.target.checked)} /> Waive the remaining notice period (no recovery in the settlement)</label></>}
      <Field label={approve ? 'Comment (optional)' : 'Reason for declining'} full><Text rows={3} value={comment} onChange={(e) => setComment(e.target.value)} /></Field>
    </div>
  </Modal>;
}

export default function Approvals() {
  const { refresh } = useApp(); const { data, error, reload } = useApi('/approvals'); const [d, setD] = useState(null); const [run] = useAction();
  const done = () => { setD(null); reload(); refresh(); };
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Approvals</h1>
    <ErrorBox>{error}</ErrorBox>
    {!data ? <Loading /> : data.length === 0 ? <Card><Empty>Nothing is waiting for you</Empty></Card> : data.map((it) => <Card key={it.kind + it.id}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <Avatar name={it.employee.full_name} photo={it.employee.photo} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row"><b>{it.employee.full_name}</b><span className="small muted">{it.employee.designation_name}</span></div>
          <div><span className="badge b-info">{KIND[it.kind]}</span> {it.title}</div>
          <div className="small">{showDates(it.dates)}{it.half_day && it.half_day !== 'none' ? ` (${it.half_day} half)` : ''}</div>
          {it.reason && <div className="small muted">“{it.reason}”</div>}
          {it.balance && !it.balance.unlimited && <div className="small muted">Balance {it.balance.available} days, {it.balance.pending} pending</div>}
        </div>
      </div>
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
        <Btn size="sm" onClick={() => setD({ item: it, approve: false })}>Decline</Btn>
        {it.kind === 'exit' ? <Btn size="sm" kind="primary" onClick={() => setD({ item: it, approve: true })}>Accept</Btn>
          : <Btn size="sm" kind="primary" icon="check" onClick={async () => { if (await run(() => api.post(PATH[it.kind](it.id), { approve: true }), 'Approved')) done(); }}>Approve</Btn>}
      </div>
    </Card>)}
    {d && <Decide {...d} onClose={() => setD(null)} onDone={done} />}
  </div>;
}
