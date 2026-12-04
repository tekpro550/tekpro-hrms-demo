import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, initConnection, connection, setConnection, setToken, hasToken, setAuthLostHandler, resetDemo } from './api.js';
import { Btn, Icon, ToastProvider, useToast, Field, Input, ErrorBox, Modal, ROLE_LABEL } from './ui.jsx';
import Home from './views/Home.jsx';
import Attendance from './views/Attendance.jsx';
import Leave from './views/Leave.jsx';
import Payslips from './views/Payslips.jsx';
import Letters from './views/Letters.jsx';
import Profile from './views/Profile.jsx';
import Approvals from './views/Approvals.jsx';
import Team from './views/Team.jsx';
import Employees from './views/Employees.jsx';
import Onboarding from './views/Onboarding.jsx';
import AttendanceBoard from './views/AttendanceBoard.jsx';
import LeaveAdmin from './views/LeaveAdmin.jsx';
import Payroll from './views/Payroll.jsx';
import HrLetters from './views/HrLetters.jsx';
import Exits from './views/Exits.jsx';
import Reports from './views/Reports.jsx';
import Settings from './views/Settings.jsx';
import Notifications from './views/Notifications.jsx';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

const VIEWS = {
  home: ['Home', 'home', Home], attendance: ['Attendance', 'clock', Attendance], leave: ['Leave', 'leave', Leave], payslips: ['Payslips', 'pay', Payslips], letters: ['My letters', 'doc', Letters], profile: ['My profile', 'user', Profile],
  approvals: ['Approvals', 'inbox', Approvals], team: ['My team', 'team', Team],
  employees: ['Employees', 'people', Employees], onboarding: ['Onboarding', 'onboard', Onboarding], board: ['Attendance board', 'clock', AttendanceBoard], leaveadmin: ['Leave admin', 'leave', LeaveAdmin],
  payroll: ['Payroll', 'pay', Payroll], hrletters: ['HR letters', 'doc', HrLetters], exits: ['Exits', 'door', Exits], reports: ['Reports', 'chart', Reports], settings: ['Settings', 'cog', Settings], notifications: ['Notifications', 'bell', Notifications],
};

function navFor(me) {
  const hr = ['admin', 'hr'].includes(me.user.role); const groups = [];
  if (me.employee) groups.push(['Me', ['home', 'attendance', 'leave', 'payslips', 'letters', 'profile']]); else groups.push(['', ['home']]);
  const manage = []; if (hr || me.is_manager) manage.push('approvals'); if (me.is_manager) manage.push('team');
  if (manage.length) groups.push(['Manage', manage]);
  if (hr) groups.push(['HR', ['employees', 'onboarding', 'board', 'leaveadmin', 'payroll', 'hrletters', 'exits', 'reports', 'settings']]);
  return groups;
}

function Shell() {
  const { me, view, seq, go, logout, approvals } = useApp();
  const [sheet, setSheet] = useState(false);
  const groups = navFor(me); const all = groups.flatMap((g) => g[1]);
  const [title, , Comp] = VIEWS[all.includes(view) || view === 'notifications' ? view : 'home'];
  const bottom = me.employee ? ['home', 'attendance', 'leave', me.is_manager || ['admin', 'hr'].includes(me.user.role) ? 'approvals' : 'payslips'] : ['home', 'employees', 'approvals', 'payroll'];
  const NavBtn = ({ k }) => <button className={'navbtn' + (view === k ? ' on' : '')} onClick={() => go(k)}><Icon name={VIEWS[k][1]} />{VIEWS[k][0]}{k === 'approvals' && approvals > 0 && <span className="count">{approvals}</span>}</button>;
  return <div className="shell">
    <nav className="side" aria-label="Main">
      <div className="brand"><img src="./icons/icon-192.png" alt="" />Demo HRMS</div>
      {groups.map(([g, ks]) => <React.Fragment key={g}>{g && <div className="group">{g}</div>}{ks.map((k) => <NavBtn key={k} k={k} />)}</React.Fragment>)}
      <div style={{ flex: 1 }} />
      <button className="navbtn" onClick={logout}><Icon name="logout" />Sign out</button>
    </nav>
    <div className="main">
      <header className="top">
        <div className="title">{title}</div>
        <Btn kind="ghost" size="sm" icon="bell" aria-label="Notifications" onClick={() => go('notifications')}>{me.unread > 0 ? me.unread : ''}</Btn>
        <span className="small muted" style={{ textAlign: 'right' }}>{me.employee?.full_name || me.user.email}<br />{ROLE_LABEL[me.user.role]}{connection()?.mode === 'demo' ? ' · demo' : ''}</span>
      </header>
      <main className="content"><Comp key={view + ':' + seq} /></main>
    </div>
    <nav className="bottom" aria-label="Quick">
      {bottom.map((k) => <button key={k} className={view === k ? 'on' : ''} onClick={() => go(k)}><Icon name={VIEWS[k][1]} size={22} />{VIEWS[k][0].replace('Attendance', 'Attend')}{k === 'approvals' && approvals > 0 && <span className="dot">{approvals}</span>}</button>)}
      <button onClick={() => setSheet(true)}><Icon name="more" size={22} />More</button>
    </nav>
    {sheet && <><div className="sheet-bg" onClick={() => setSheet(false)} /><div className="sheet" role="menu">
      {all.filter((k) => !bottom.includes(k)).map((k) => <button key={k} onClick={() => { setSheet(false); go(k); }}><Icon name={VIEWS[k][1]} size={22} />{VIEWS[k][0]}</button>)}
      <button onClick={() => { setSheet(false); logout(); }}><Icon name="logout" size={22} />Sign out</button>
    </div></>}
  </div>;
}

function Login({ onDone }) {
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [server, setServer] = useState(false); const c = connection(); const [demoLogins, setDemoLogins] = useState([]);
  useEffect(() => { if (c?.mode === 'demo') import('@hrms/core').then((m) => setDemoLogins(m.DEMO_LOGINS)); }, [c?.mode]);
  const submit = async (e, em = email, p = pw) => {
    e?.preventDefault(); setErr(''); setBusy(true);
    try { const r = await api.post('/auth/login', { email: em, password: p }); setToken(r.token); onDone(); } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return <div className="login"><div className="card">
    <div className="row" style={{ marginBottom: 18 }}><img src="./icons/icon-192.png" width="44" height="44" style={{ borderRadius: 12 }} alt="" /><div><h1 style={{ fontSize: 21 }}>Demo HRMS <span className="small muted" style={{ fontWeight: 500 }}>by Tekpro</span></h1><div className="small muted">Attendance, leave, payroll and letters</div></div></div>
    <form className="stack" onSubmit={submit}>
      <Field label="Work email"><Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Password"><Input type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
      <ErrorBox>{err}</ErrorBox>
      <Btn kind="primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Btn>
    </form>
    {c?.mode === 'demo' && <div style={{ marginTop: 20 }}>
      <div className="note" style={{ marginBottom: 10 }}>Demo mode: sample data stored only on this device. Tap a role to try it.</div>
      <div className="demo-pick">{demoLogins.map((d) => <button key={d.email} disabled={busy} onClick={() => submit(null, d.email, 'Demo@1234')}><b>{d.role}</b><span>{d.who}</span></button>)}</div>
    </div>}
    <div className="row" style={{ marginTop: 18 }}><span className="small muted">{c?.mode === 'demo' ? 'Running in demo mode' : `Server: ${c?.url || 'this site'}`}</span><span className="sp" /><Btn size="sm" kind="ghost" onClick={() => setServer(true)}>Change server</Btn></div>
    {server && <ServerModal onClose={() => setServer(false)} onDone={() => { setServer(false); onDone(true); }} />}
  </div></div>;
}

function ServerModal({ onClose, onDone }) {
  const c = connection(); const [url, setUrl] = useState(c?.url || ''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const use = async (mode) => { setBusy(true); setErr(''); try { await setConnection(mode, url); onDone(); } catch (e) { setErr(e.message); } finally { setBusy(false); } };
  return <Modal title="Connect to your HRMS server" onClose={onClose} footer={<><Btn onClick={() => use('demo')} disabled={busy}>Use demo data</Btn><Btn kind="primary" onClick={() => use('server')} disabled={busy || !url}>Connect</Btn></>}>
    <div className="stack">
      <p style={{ margin: 0 }}>Enter the address where Demo HRMS is hosted, for example https://hr.yourcompany.com</p>
      <Field label="Server address"><Input value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} /></Field>
      <ErrorBox>{err}</ErrorBox>
      {c?.mode === 'demo' && <Btn size="sm" kind="danger" onClick={async () => { await resetDemo(); onDone(); }}>Reset demo data</Btn>}
    </div>
  </Modal>;
}

function Root() {
  const [ready, setReady] = useState(false); const [me, setMe] = useState(null); const [meta, setMeta] = useState(null); const [approvals, setApprovals] = useState(0);
  const [view, setView] = useState((location.hash || '#home').slice(1) || 'home'); const toast = useToast();
  const [nav, setNav] = useState({}); const [seq, setSeq] = useState(0);
  const loadMe = useCallback(async () => {
    if (!hasToken()) { setMe(null); return; }
    try { const m = await api.get('/auth/me'); setMe(m); const [mt, ap] = await Promise.all([api.get('/meta'), api.get('/approvals')]); setMeta(mt); setApprovals(ap.length); } catch { setMe(null); }
  }, []);
  useEffect(() => { (async () => { await initConnection(); await loadMe(); setReady(true); })(); }, [loadMe]);
  useEffect(() => { setAuthLostHandler(() => { setMe(null); toast('Please sign in again', true); }); }, [toast]);
  useEffect(() => { const h = () => setView((location.hash || '#home').slice(1) || 'home'); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  const go = useCallback((v, params = {}) => { setNav(params); setSeq((n) => n + 1); if (location.hash !== '#' + v) { try { location.hash = v; } catch { /* sandboxed */ } } setView(v); window.scrollTo?.(0, 0); }, []);
  const refresh = useCallback(async () => { if (!hasToken()) return; try { const [m, ap] = await Promise.all([api.get('/auth/me'), api.get('/approvals')]); setMe(m); setApprovals(ap.length); } catch { /* ignore */ } }, []);
  const reloadMeta = useCallback(async () => setMeta(await api.get('/meta')), []);
  const logout = useCallback(async () => { const p = api.post('/auth/logout').catch(() => {}); setToken(null); setMe(null); go('home'); await p; }, [go]);
  if (!ready) return <div className="login"><div style={{ color: '#fff' }}>Loading…</div></div>;
  if (!me || !meta) return <Login onDone={async () => { await loadMe(); go('home'); }} />;
  const isHR = ['admin', 'hr'].includes(me.user.role);
  return <Ctx.Provider value={{ me, meta, view, seq, go, nav, logout, refresh, reloadMeta, approvals, isHR, isAdmin: me.user.role === 'admin' }}><Shell /></Ctx.Provider>;
}

export default function App() { return <ToastProvider><Root /></ToastProvider>; }
