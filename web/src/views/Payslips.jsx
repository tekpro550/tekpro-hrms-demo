import React, { useState } from 'react';
import { download } from '../api.js';
import { useApp } from '../App.jsx';
import { Card, Btn, useApi, useAction, Modal, Loading, Empty, ErrorBox, DocView, inr, monthLabel } from '../ui.jsx';

export function PayslipModal({ id, onClose }) {
  const { data, error } = useApi(`/payslips/${id}`); const [run, busy] = useAction();
  return <Modal wide title={data ? `Payslip for ${monthLabel(data.payslip.month)}` : 'Payslip'} onClose={onClose}
    footer={<><Btn onClick={onClose}>Close</Btn><Btn kind="primary" icon="download" disabled={busy || !data} onClick={() => run(() => download(`/payslips/${id}/pdf`), 'Payslip saved')}>Download PDF</Btn></>}>
    <ErrorBox>{error}</ErrorBox>{!data && !error ? <Loading /> : data && <DocView doc={data.doc} />}
  </Modal>;
}

export default function Payslips() {
  const { me } = useApp(); const { data, error } = useApi('/payslips'); const [open, setOpen] = useState(null); const [run] = useAction();
  if (!me.employee) return <Empty>No employee profile is linked to this login.</Empty>;
  const fy = (m) => { const y = Number(m.slice(0, 4)); return Number(m.slice(5, 7)) >= 4 ? `FY ${y}-${String(y + 1).slice(2)}` : `FY ${y - 1}-${String(y).slice(2)}`; };
  const groups = {}; for (const p of data || []) (groups[fy(p.month)] ||= []).push(p);
  return <div className="stack" style={{ gap: 16 }}>
    <h1>Payslips</h1>
    <ErrorBox>{error}</ErrorBox>
    {!data ? <Loading /> : data.length === 0 ? <Card><Empty>Your payslips appear here after payroll is finalised each month.</Empty></Card> :
      Object.entries(groups).map(([g, list]) => <Card key={g} title={g} actions={<span className="small muted">Net {inr(list.reduce((t, p) => t + p.net_pay, 0))} · TDS {inr(list.reduce((t, p) => t + (p.deductions.find((d) => d.code === 'TDS')?.amount || 0), 0))}</span>}>
        {list.map((p) => <div key={p.id} className="list-item">
          <div style={{ flex: 1 }}><b>{monthLabel(p.month)}</b><div className="small muted">Gross {inr(p.gross)} · Deductions {inr(p.total_deductions)}{p.lop_days ? ` · ${p.lop_days} LOP days` : ''}</div></div>
          <b className="nowrap">{inr(p.net_pay)}</b>
          <Btn size="sm" icon="eye" aria-label="View" onClick={() => setOpen(p.id)}>View</Btn>
          <Btn size="sm" kind="ghost" icon="download" aria-label="Download PDF" onClick={() => run(() => download(`/payslips/${p.id}/pdf`), 'Payslip saved')} />
        </div>)}
      </Card>)}
    {open && <PayslipModal id={open} onClose={() => setOpen(null)} />}
  </div>;
}
