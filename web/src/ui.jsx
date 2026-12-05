import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const P = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 4v5l3 2', leave: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  pay: 'M3 6h18v12H3zM3 10h18M7 15h4', doc: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9c1-4 4-6 8-6s7 2 8 6',
  team: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c.7-3.4 3.4-5 7-5s6.3 1.6 7 5M17 11a3 3 0 1 0-1-5.8M18 15c2 .5 3.5 2 4 5', check: 'M4 12l5 5L20 6',
  inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5', people: 'M7 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM1 20c.5-3 3-5 6-5s5.5 2 6 5M11 20c.5-3 3-5 6-5s5.5 2 6 5',
  plus: 'M12 5v14M5 12h14', door: 'M5 21V4h10v17M15 12h6M18 9l3 3-3 3M9 12h.01', cog: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4', more: 'M5 12h.01M12 12h.01M19 12h.01', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', download: 'M12 4v11M7 10l5 5 5-5M5 20h14', eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  x: 'M6 6l12 12M18 6L6 18', back: 'M15 6l-6 6 6 6', onboard: 'M12 3v12M7 8l5-5 5 5M4 15v5h16v-5', upload: 'M12 20V8M7 13l5-5 5 5M5 4h14',
};
export const Icon = ({ name, size = 18 }) => <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name] || P.doc} /></svg>;

const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [t, setT] = useState(null); const timer = useRef();
  const show = useCallback((msg, err = false) => { clearTimeout(timer.current); setT({ msg, err }); timer.current = setTimeout(() => setT(null), err ? 5500 : 3200); }, []);
  return <ToastCtx.Provider value={show}>{children}{t && <div role="status" className={'toast' + (t.err ? ' err' : '')}>{t.msg}</div>}</ToastCtx.Provider>;
}
export const useToast = () => useContext(ToastCtx);

export function useApi(path, query, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const key = path + JSON.stringify(query || {});
  const load = useCallback(async () => {
    if (!path) { set({ data: null, error: null, loading: false }); return; }
    set((s) => ({ ...s, loading: true }));
    try { set({ data: await api.get(path, query), error: null, loading: false }); } catch (e) { set({ data: null, error: e.message, loading: false }); }
  }, [key]); // eslint-disable-line
  useEffect(() => { load(); }, [load, ...deps]); // eslint-disable-line
  return { ...state, reload: load };
}

// Runs an action with a busy flag and toasts the result.
export function useAction() {
  const toast = useToast(); const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, okMsg) => { setBusy(true); try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { toast(e.message, true); return undefined; } finally { setBusy(false); } }, [toast]);
  return [run, busy];
}

export const Btn = ({ kind = '', size = '', icon, children, ...p }) => <button type="button" className={`btn ${kind} ${size}`} {...p}>{icon && <Icon name={icon} />}{children}</button>;
export const Card = ({ title, actions, children, className = '', flush }) => <section className={`card ${flush ? 'flush' : ''} ${className}`}>{(title || actions) && <div className="card-h" style={flush ? { padding: '16px 18px 0' } : undefined}>{title && <h2>{title}</h2>}{actions}</div>}{children}</section>;
export const Field = ({ label, children, full, hint }) => <label className={'field' + (full ? ' full' : '')}><span>{label}</span>{children}{hint && <small className="muted">{hint}</small>}</label>;
export const Input = (p) => <input className="input" {...p} value={p.value ?? ''} />;
export const Select = ({ options, placeholder, ...p }) => <select className="input" {...p} value={p.value ?? ''}>{placeholder !== false && <option value="">{placeholder || 'Choose'}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
export const Text = (p) => <textarea className="input" {...p} value={p.value ?? ''} />;
export const Empty = ({ children }) => <div className="empty">{children}</div>;
export const Loading = () => <div className="empty">Loading…</div>;
export const ErrorBox = ({ children }) => children ? <div className="err-box">{children}</div> : null;

const STATUS = {
  approved: 'b-ok', active: 'b-ok', finalized: 'b-ok', settled: 'b-ok', present: 'b-ok', office: 'b-ok', joined: 'b-ok', accepted: 'b-ok', final: 'b-ok',
  pending: 'b-warn', submitted: 'b-warn', draft: 'b-warn', probation: 'b-warn', notice: 'b-warn', clearance: 'b-warn', offer_sent: 'b-info', offer_draft: '', onboarding: 'b-info',
  rejected: 'b-bad', absent: 'b-bad', declined: 'b-bad', exited: '', cancelled: '', withdrawn: '', wfh: 'b-wfh', field: 'b-info', leave: 'b-info', not_in: 'b-warn',
};
const LABEL = { office: 'Office', field: 'Field', wfh: 'WFH', offer_draft: 'Offer draft', offer_sent: 'Offer sent', not_in: 'Not in yet', half_day: 'Half day', finalized: 'Finalised', clearance: 'Clearance' };
export const Badge = ({ s, children }) => <span className={'badge ' + (STATUS[s] || '')}>{children || LABEL[s] || (s ? s[0].toUpperCase() + s.slice(1).replace(/_/g, ' ') : '')}</span>;

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}><div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
    <div className="modal-h"><h2>{title}</h2><Btn kind="ghost" size="sm" icon="x" aria-label="Close" onClick={onClose} /></div>
    <div className="modal-b">{children}</div>{footer && <div className="modal-f">{footer}</div>}</div></div>;
}

export function Confirm({ title, text, okLabel = 'Confirm', danger, onOk, onClose, children }) {
  const [run, busy] = useAction();
  return <Modal title={title} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn kind={danger ? 'danger' : 'primary'} disabled={busy} onClick={async () => { const r = await run(onOk); if (r !== undefined) onClose(); }}>{okLabel}</Btn></>}>{text && <p style={{ marginTop: 0 }}>{text}</p>}{children}</Modal>;
}

export function Tabs({ tabs, value, onChange }) {
  return <div className="tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} className={'tab' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>{l}</button>)}</div>;
}

export const Avatar = ({ name = '', photo, lg }) => photo ? <img className={'avatar' + (lg ? ' lg' : '')} src={photo} alt="" /> : <span className={'avatar' + (lg ? ' lg' : '')}>{name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>;

// HTML preview of a letter, payslip or settlement document.
export function DocView({ doc }) {
  if (!doc) return null; const c = doc.company || {};
  return <div className="doc">
    <div className="lh"><b>{c.name}</b>{c.line && <div>{c.line}</div>}{c.contact && <div>{c.contact}</div>}{c.ids && <div>{c.ids}</div>}</div>
    {(doc.ref || doc.date) && <div className="row small"><span>{doc.ref && `Ref: ${doc.ref}`}</span><span className="sp" /><span>{doc.date && `Date: ${doc.date}`}</span></div>}
    {doc.to?.length > 0 && <div style={{ margin: '12px 0' }}>{doc.to.map((l, i) => <div key={i}>{l}</div>)}</div>}
    <h3>{doc.title}</h3>
    {doc.blocks.map((b, i) => {
      if (b.type === 'p') return <p key={i} style={{ whiteSpace: 'pre-wrap' }}>{b.text}</p>;
      if (b.type === 'small') return <p key={i} style={{ fontSize: 12, color: '#6b7a8c' }}>{b.text}</p>;
      if (b.type === 'kv') return <div key={i} className="kvg">{b.rows.map(([k, v]) => <div key={k}><span>{k}</span> {v}</div>)}</div>;
      if (b.type === 'net') return <div key={i}><div className="net"><span>{b.label}</span><span>{b.value}</span></div><div style={{ fontSize: 12, marginTop: 4 }}>{b.words}</div></div>;
      if (b.type === 'table') return <div key={i} className="scroll">{b.title && <b>{b.title}</b>}<table><thead><tr>{b.head.map((h, j) => <th key={j} style={{ textAlign: b.align?.[j] === 'r' ? 'right' : 'left' }}>{h}</th>)}</tr></thead><tbody>{b.rows.map((r, j) => <tr key={j} style={b.boldLast && j === b.rows.length - 1 ? { fontWeight: 700 } : undefined}>{r.map((c2, k) => <td key={k} style={{ textAlign: b.align?.[k] === 'r' ? 'right' : 'left', whiteSpace: b.align?.[k] === 'r' ? 'nowrap' : undefined }}>{c2}</td>)}</tr>)}</tbody></table></div>;
      return null;
    })}
    {doc.sign && <div style={{ marginTop: 28 }}><div>For {doc.sign.company}</div><div style={{ height: 36 }} /><b>{doc.sign.name}</b><div>{doc.sign.title}</div></div>}
  </div>;
}

export const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
export const fmtDate = (d) => { if (!d) return ''; const x = new Date(d.length > 10 ? d : d + 'T00:00:00Z'); return x.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', ...(d.length > 10 ? {} : { timeZone: 'UTC' }) }); };
export const fmtTime = (iso) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }) : '';
export const monthLabel = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };
export const addMonth = (m, n) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7); };
export const hrs = (min) => min == null ? '' : `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
export const dateRange = (a, b) => a === b ? fmtDate(a) : `${fmtDate(a)} to ${fmtDate(b)}`;
export const ROLE_LABEL = { admin: 'Admin', hr: 'HR', manager: 'Manager', employee: 'Employee' };
