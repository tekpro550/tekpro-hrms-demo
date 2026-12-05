import React, { useEffect, useState } from 'react';
import { api, getLocation, isNative } from '../api.js';
import { Btn, Badge, useApi, useAction, fmtTime, hrs, Text } from '../ui.jsx';
import { useApp } from '../App.jsx';

const standalone = () => isNative() || window.matchMedia?.('(display-mode: standalone)').matches;

export default function CheckInCard({ onChange }) {
  const { refresh } = useApp();
  const { data, reload, error } = useApi('/attendance/today');
  const [now, setNow] = useState(new Date()); const [note, setNote] = useState(''); const [mode, setMode] = useState('office'); const [locMsg, setLocMsg] = useState('');
  const [run, busy] = useAction();
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);
  if (error) return <section className="card checkin"><div>{error}</div></section>;
  if (!data) return <section className="card checkin"><div className="muted">Loading…</div></section>;
  const rec = data.record; const P = data.policy;
  const act = async (kind) => {
    setLocMsg('Getting your location…');
    const loc = P.require_location ? await getLocation() : {};
    setLocMsg(loc.error ? loc.error : loc.lat ? `Location captured (accuracy about ${loc.accuracy} m)` : '');
    const body = { mode: P.work_mode === 'office_and_wfh' ? mode : 'wfh', note, lat: loc.lat ?? null, lng: loc.lng ?? null, accuracy: loc.accuracy ?? null, source: standalone() ? 'app' : 'web' };
    const r = await run(() => api.post(kind === 'in' ? '/attendance/check-in' : '/attendance/check-out', body), kind === 'in' ? 'Checked in. Have a good day!' : 'Checked out. See you tomorrow!');
    if (r) { await reload(); refresh(); onChange?.(); }
  };
  const worked = rec ? (rec.check_out ? rec.worked_minutes : Math.round((now - new Date(rec.check_in)) / 60000)) : 0;
  const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  return <section className="card checkin">
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <div><div className="clock">{timeStr}</div><div className="muted">{now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}</div></div>
      <span className="sp" />
      {rec && <Badge s={rec.mode || 'wfh'}>{({ office: 'Office', field: 'Field' })[rec.mode] || 'Work from home'}</Badge>}
    </div>
    <div style={{ marginTop: 16 }}>
      {data.holiday && !rec && <p>Today is a holiday: {data.holiday}. You can still check in if you are working.</p>}
      {data.on_leave && !rec && <p>You are on leave today.</p>}
      {!rec && <div className="stack">
        {P.work_mode === 'office_and_wfh'
          ? <><div className="small muted">Where are you working today?</div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>{[['office', 'Office'], ['wfh', 'Work from home'], ...(P.allow_field !== false ? [['field', 'Field']] : [])].map(([k, l]) => <button key={k} type="button" className={mode === k ? 'btn primary' : 'btn'} aria-pressed={mode === k} onClick={() => setMode(k)} style={mode === k ? undefined : { background: 'rgba(255,255,255,.14)', color: '#fff', border: '1px solid rgba(255,255,255,.4)' }}>{l}</button>)}</div></>
          : <div className="small muted">You are checking in for work from home. No approval needed.</div>}
        {<Text rows={2} placeholder="What are you working on today? (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ background: 'rgba(255,255,255,.95)', color: '#0f1f33' }} />}
        <div><Btn kind="primary" size="big" icon="pin" disabled={busy} onClick={() => act('in')}>{busy ? 'Checking in…' : 'Check in'}</Btn></div>
      </div>}
      {rec && <div className="row" style={{ gap: 24 }}>
        <div><div className="muted small">Checked in</div><b style={{ fontSize: 20 }}>{fmtTime(rec.check_in)}</b></div>
        <div><div className="muted small">Checked out</div><b style={{ fontSize: 20 }}>{rec.check_out ? fmtTime(rec.check_out) : '…'}</b></div>
        <div><div className="muted small">Worked</div><b style={{ fontSize: 20 }}>{hrs(worked)}</b></div>
        <span className="sp" />
        {!rec.check_out && <Btn kind="ok" size="big" icon="check" disabled={busy} onClick={() => act('out')}>{busy ? 'Saving…' : 'Check out'}</Btn>}
      </div>}
      {rec?.flags?.late_minutes > 0 && <div className="small muted" style={{ marginTop: 4 }}>Checked in {rec.flags.late_minutes} minutes after the grace time</div>}
      {locMsg && <div className="small muted" style={{ marginTop: 8 }}>{locMsg}</div>}
    </div>
  </section>;
}
