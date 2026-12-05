// The HRMS API. One dispatcher serves the Node server (over HTTP) and the in browser demo (direct calls).
import { DEFAULT_POLICY, DEFAULT_LEAVE_TYPES, ONBOARDING_CHECKLIST, EXIT_CHECKLIST } from './defaults.js';
import { payrollSettings, salaryStructure, computePayslip, computeFnf } from './payroll.js';
import { DEFAULT_TEMPLATES, REVISION_LETTERS, LETTER_TYPES, renderLetterDoc, payslipDoc, fnfDoc } from './letters.js';
import { renderPdf } from './pdf.js';
import { hashPassword, verifyPassword, sha256, newToken, passwordProblem } from './auth.js';
import {
  TZ_DEFAULT, dateInTz, nowIso, addDays, diffDays, weekday, daysInMonth, monthStart, monthEnd, eachDay, addMonths, addMonthsToDate, fyOf,
  monthsBetween, distanceM, round2, HttpError, bad, forbidden, notFound, uid, inr, monthLabel,
} from './util.js';

const HR = ['admin', 'hr'];
const SELF_EDITABLE = ['phone', 'personal_email', 'address', 'emergency_contact', 'blood_group', 'marital_status', 'bank', 'tax_regime', 'tax_declarations', 'photo'];
const HR_EDITABLE = ['emp_code', 'first_name', 'last_name', 'email', 'personal_email', 'phone', 'dob', 'gender', 'marital_status', 'blood_group', 'address', 'emergency_contact', 'department_id', 'designation_id', 'location_id', 'manager_id', 'employment_type', 'work_mode', 'date_of_joining', 'probation_end', 'confirmation_date', 'status', 'notice_days', 'pan', 'aadhaar_last4', 'uan', 'esic_no', 'bank', 'tax_regime', 'tax_declarations', 'photo', 'salary_overrides'];
const SETTINGS_KINDS = { departments: ['name', 'head_id'], designations: ['name', 'level'], locations: ['name', 'address'], leave_types: ['code', 'name', 'annual_quota', 'accrual', 'carry_forward_max', 'encashable', 'paid', 'allow_half_day', 'gender', 'active', 'color'] };

export function createApi(S, opts = {}) {
  // ---------- shared helpers ----------
  const company = () => S.get('company', 'company') || {};
  const policy = () => ({ ...DEFAULT_POLICY, ...(company().policy || {}) });
  const pset = () => payrollSettings(company());
  const tz = () => company().timezone || TZ_DEFAULT;
  const today = () => (opts.today ? opts.today() : dateInTz(new Date(), tz()));
  const audit = (ctx, action, entity, entity_id, detail = '') => S.insert('audit_log', { user_id: ctx?.user?.id || null, action, entity, entity_id, detail: String(detail).slice(0, 500) });
  const notify = (userIds, title, body, view) => { for (const u of new Set(userIds.filter(Boolean))) S.insert('notifications', { user_id: u, title, body, view, read: false }); };
  const hrUserIds = () => S.list('users', { active: true }).filter((u) => HR.includes(u.role)).map((u) => u.id);
  const userOfEmp = (empId) => (empId ? S.find('users', { employee_id: empId }) : null);
  const isHR = (ctx) => HR.includes(ctx.user.role);
  const fullName = (e) => (e ? `${e.first_name || ''} ${e.last_name || ''}`.trim() : '');
  const need = (cond, msg) => { if (!cond) throw bad(msg); };
  const requireHR = (ctx) => { if (!isHR(ctx)) throw forbidden(); };
  const requireAdmin = (ctx) => { if (ctx.user.role !== 'admin') throw forbidden('Only an admin can do this'); };

  const lookups = () => ({
    dept: Object.fromEntries(S.list('departments').map((x) => [x.id, x.name])),
    desig: Object.fromEntries(S.list('designations').map((x) => [x.id, x.name])),
    loc: Object.fromEntries(S.list('locations').map((x) => [x.id, x.name])),
    emp: Object.fromEntries(S.list('employees').map((x) => [x.id, fullName(x)])),
  });
  const expand = (e, L = lookups()) => e && ({ ...e, full_name: fullName(e), department_name: L.dept[e.department_id] || '', designation_name: L.desig[e.designation_id] || '', location_name: L.loc[e.location_id] || '', manager_name: L.emp[e.manager_id] || '' });
  const brief = (e, L) => { const x = expand(e, L); return { id: x.id, emp_code: x.emp_code, full_name: x.full_name, first_name: x.first_name, last_name: x.last_name, email: x.email, phone: x.phone, designation_name: x.designation_name, department_name: x.department_name, location_name: x.location_name, manager_id: x.manager_id, manager_name: x.manager_name, status: x.status, work_mode: x.work_mode, date_of_joining: x.date_of_joining, dob: x.dob, photo: x.photo, gender: x.gender }; };
  const sanitize = (e, ctx) => {
    if (!e) return e;
    const self = ctx.emp && ctx.emp.id === e.id;
    if (isHR(ctx) || self) return e;
    const out = { ...e }; for (const k of ['pan', 'aadhaar_last4', 'uan', 'esic_no', 'bank', 'ctc_annual', 'salary_overrides', 'tax_declarations', 'tax_regime', 'personal_email', 'address', 'emergency_contact', 'dob', 'marital_status']) delete out[k];
    return out;
  };
  const getEmp = (id) => { const e = S.get('employees', id); if (!e) throw notFound('Employee not found'); return e; };
  const reportIds = (managerId) => {
    const all = S.list('employees'); const out = new Set(); const walk = (m) => { for (const e of all) if (e.manager_id === m && !out.has(e.id)) { out.add(e.id); walk(e.id); } };
    walk(managerId); return out;
  };
  const canSee = (ctx, empId) => isHR(ctx) || (ctx.emp && (ctx.emp.id === empId || reportIds(ctx.emp.id).has(empId)));
  const requireSee = (ctx, empId) => { if (!canSee(ctx, empId)) throw forbidden(); };
  const canApprove = (ctx, empId) => {
    if (isHR(ctx)) return true;
    if (!ctx.emp || ctx.emp.id === empId) return false;
    if (policy().leave_approver === 'hr') return false;
    const e = S.get('employees', empId); return !!e && (e.manager_id === ctx.emp.id || reportIds(ctx.emp.id).has(empId));
  };
  const approverUsers = (empId) => { const e = S.get('employees', empId); const m = e && e.manager_id && policy().leave_approver !== 'hr' ? userOfEmp(e.manager_id) : null; return m ? [m.id] : hrUserIds(); };
  const myEmpId = (ctx, q) => { const id = q?.employee_id || ctx.emp?.id; need(id, 'No employee profile linked to this login'); requireSee(ctx, id); return id; };

  // ---------- calendar ----------
  const holidaysMap = () => Object.fromEntries(S.list('holidays').filter((h) => !h.optional).map((h) => [h.date, h.name]));
  const isWorkingDay = (date, P = policy(), H = holidaysMap()) => P.work_week.includes(weekday(date)) && !H[date];
  const workingDays = (from, to, P, H) => eachDay(from, to).filter((d) => isWorkingDay(d, P, H));
  const leaveDays = (from, to, half) => { if (half && half !== 'none') return 0.5; return workingDays(from, to).length; };

  // Status of every day of a month for one employee. Used by the attendance calendar and payroll.
  function monthDays(empId, month) {
    const e = getEmp(empId), P = policy(), H = holidaysMap(), t = today();
    const from = monthStart(month), to = monthEnd(month);
    const att = Object.fromEntries(S.list('attendance', { employee_id: empId }).filter((a) => a.date >= from && a.date <= to).map((a) => [a.date, a]));
    const types = Object.fromEntries(S.list('leave_types').map((x) => [x.id, x]));
    const leaves = S.list('leave_requests', { employee_id: empId, status: 'approved' }).filter((l) => l.to_date >= from && l.from_date <= to);
    return eachDay(from, to).map((d) => {
      const a = att[d]; const lv = leaves.find((l) => l.from_date <= d && l.to_date >= d); const lt = lv && types[lv.leave_type_id];
      const base = { date: d, attendance: a || null, leave: lv ? { code: lt?.code, name: lt?.name, paid: lt?.paid !== false, half: lv.half_day !== 'none' ? lv.half_day : null } : null };
      if (d < e.date_of_joining || (e.exit_date && d > e.exit_date)) return { ...base, status: 'na', lop: 0 };
      if (H[d]) return { ...base, status: 'holiday', label: H[d], lop: 0 };
      if (!P.work_week.includes(weekday(d))) return { ...base, status: a ? 'wfh' : 'weekoff', mode: a?.mode, lop: 0 };
      const worked = a ? (a.worked_minutes ?? (a.check_out ? 0 : (d === t ? P.full_day_minutes : 0))) : 0;
      const attFull = a && (worked >= P.full_day_minutes || (!a.check_out && d === t) || (a.check_out == null && d < t));
      const attHalf = a && !attFull && worked >= P.half_day_minutes;
      if (lv && !base.leave.half) return { ...base, status: 'leave', lop: base.leave.paid ? 0 : 1 };
      if (lv && base.leave.half) { const leaveLop = base.leave.paid ? 0 : 0.5; const workPart = a && (attFull || attHalf || worked > 0) ? 0 : (d > t ? 0 : (P.absent_as_lop ? 0.5 : 0)); return { ...base, status: 'half_leave', mode: a?.mode, lop: leaveLop + workPart }; }
      if (attFull) return { ...base, status: 'wfh', mode: 'wfh', missed_checkout: !a.check_out && d < t, lop: 0 };
      if (attHalf) return { ...base, status: 'half_day', mode: a.mode, lop: P.absent_as_lop ? 0.5 : 0 };
      if (d > t) return { ...base, status: 'upcoming', lop: 0 };
      if (d === t) return { ...base, status: a ? 'wfh' : 'pending', mode: a?.mode, lop: 0 };
      return { ...base, status: 'absent', lop: P.absent_as_lop ? 1 : 0 };
    });
  }
  function monthSummary(days) {
    const c = { present: 0, wfh: 0, half_day: 0, leave: 0, half_leave: 0, absent: 0, holiday: 0, weekoff: 0, na: 0, upcoming: 0, pending: 0, lop: 0 };
    for (const d of days) { c[d.status] = (c[d.status] || 0) + 1; c.lop += d.lop; }
    c.lop = round2(c.lop); return c;
  }

  // ---------- leave balances ----------
  function balances(empId, year, asOf) {
    const e = getEmp(empId), t = asOf || today(), y = Number(year) || Number(t.slice(0, 4));
    const reqs = S.list('leave_requests', { employee_id: empId }).filter((r) => r.from_date.slice(0, 4) === String(y));
    const adj = S.list('leave_adjustments', { employee_id: empId, year: y });
    return S.list('leave_types', { active: true }).filter((lt) => !lt.gender || !e.gender || lt.gender === e.gender).map((lt) => {
      const joinMonth = e.date_of_joining && e.date_of_joining.slice(0, 4) === String(y) ? Number(e.date_of_joining.slice(5, 7)) : 1;
      const curMonth = String(y) < t.slice(0, 4) ? 12 : String(y) > t.slice(0, 4) ? 0 : Number(t.slice(5, 7));
      let entitled = 0;
      if (lt.accrual === 'annual') entitled = Math.round(lt.annual_quota * (13 - joinMonth) / 12 * 2) / 2;
      else if (lt.accrual === 'monthly') entitled = Math.max(0, Math.round(lt.annual_quota / 12 * Math.max(0, curMonth - joinMonth + 1) * 2) / 2);
      const adjust = adj.filter((a) => a.leave_type_id === lt.id).reduce((s, a) => s + a.days, 0);
      const used = reqs.filter((r) => r.leave_type_id === lt.id && r.status === 'approved').reduce((s, r) => s + r.days, 0);
      const pending = reqs.filter((r) => r.leave_type_id === lt.id && r.status === 'pending').reduce((s, r) => s + r.days, 0);
      const unlimited = lt.code === 'LOP';
      return { leave_type_id: lt.id, code: lt.code, name: lt.name, color: lt.color, paid: lt.paid, encashable: lt.encashable, allow_half_day: lt.allow_half_day, entitled, adjustment: adjust, used, pending, available: unlimited ? null : round2(entitled + adjust - used), unlimited };
    });
  }

  // ---------- payroll ----------
  function ytdFor(empId, month) {
    const fy = fyOf(month); const slips = S.list('payslips', { employee_id: empId, status: 'final' }).filter((p) => p.month >= fy.start && p.month < month);
    return { gross: slips.reduce((t, p) => t + p.gross, 0), tds: slips.reduce((t, p) => t + (p.deductions.find((d) => d.code === 'TDS')?.amount || 0), 0), pf: slips.reduce((t, p) => t + (p.deductions.find((d) => d.code === 'PF')?.amount || 0), 0), pt: slips.reduce((t, p) => t + (p.deductions.find((d) => d.code === 'PT')?.amount || 0), 0) };
  }
  function slipFor(emp, month, adjustments = []) {
    const days = monthDays(emp.id, month), dim = daysInMonth(month);
    const na = days.filter((d) => d.status === 'na').length; const lop = round2(days.reduce((t, d) => t + d.lop, 0));
    const paid = round2(Math.max(0, dim - na - lop));
    const r = computePayslip({ employee: emp, month, daysInMonth: dim, paidDays: paid, lopDays: lop, adjustments, ytd: ytdFor(emp.id, month) }, pset());
    return { ...r, snapshot: { name: fullName(emp), emp_code: emp.emp_code, ctc_annual: emp.ctc_annual, not_employed_days: na } };
  }
  function eligibleForPayroll(month) {
    const from = monthStart(month), to = monthEnd(month);
    return S.list('employees').filter((e) => e.ctc_annual > 0 && e.date_of_joining && e.date_of_joining <= to && (!e.exit_date || e.exit_date >= from) && e.status !== 'onboarding_pending');
  }
  function runTotals(runId) {
    const ps = S.list('payslips', { run_id: runId });
    return { employees: ps.length, gross: ps.reduce((t, p) => t + p.gross, 0), deductions: ps.reduce((t, p) => t + p.total_deductions, 0), net: ps.reduce((t, p) => t + p.net_pay, 0), employer_pf: ps.reduce((t, p) => t + (p.employer?.pf || 0), 0), employer_esi: ps.reduce((t, p) => t + (p.employer?.esi || 0), 0), tds: ps.reduce((t, p) => t + (p.deductions.find((d) => d.code === 'TDS')?.amount || 0), 0) };
  }
  function computeRun(run) {
    S.tx(() => {
      const existing = Object.fromEntries(S.list('payslips', { run_id: run.id }).map((p) => [p.employee_id, p]));
      const emps = eligibleForPayroll(run.month);
      for (const e of emps) {
        const prev = existing[e.id]; const slip = slipFor(e, run.month, prev?.adjustments || []);
        if (prev) S.update('payslips', prev.id, { ...slip, status: 'draft' }); else S.insert('payslips', { ...slip, run_id: run.id, employee_id: e.id, status: 'draft' });
        delete existing[e.id];
      }
      for (const p of Object.values(existing)) S.remove('payslips', p.id);
      S.update('payroll_runs', run.id, { totals: runTotals(run.id) });
    });
  }

  // A manager must be an active employee and cannot be someone who already reports up to this person.
  function checkManager(empId, managerId) {
    const m = S.get('employees', managerId); need(m && m.status !== 'exited', 'Choose an active employee as the manager');
    let cur = m, hops = 0;
    while (cur && cur.manager_id && hops++ < 50) { need(cur.manager_id !== empId, `${fullName(m)} already reports up to ${fullName(S.get('employees', empId))}, so this would make a loop`); cur = S.get('employees', cur.manager_id); }
  }

  // ---------- letters ----------
  const nextRef = (type) => { const n = S.count('letters') + 1; const c = company(); const code = (c.name || 'HR').split(/\s+/).map((w) => w[0]).join('').toUpperCase().slice(0, 4); return `${code}/HR/${type.slice(0, 3).toUpperCase()}/${today().slice(0, 4)}/${String(n).padStart(4, '0')}`; };
  // Adds any built in template that an older database does not have yet, so it shows in the editor.
  function syncTemplates() {
    const have = new Set(S.list('letter_templates').map((t) => t.type));
    for (const t of DEFAULT_TEMPLATES) if (!have.has(t.type)) S.insert('letter_templates', { type: t.type, name: t.name, title: t.title, body: t.body, active: true });
  }
  // Letter values for an increment, raise or promotion, taken from a salary revision.
  function revisionExtra(employee_id, rev) {
    const revs = S.list('salary_revisions', { employee_id }, { orderBy: 'effective_from', desc: true });
    const r = rev || revs[0]; if (!r) return {};
    const prev = r.previous_ctc || revs.find((x) => x.id !== r.id && x.effective_from <= r.effective_from)?.ctc_annual || 0;
    const L = lookups();
    return { previous_ctc: prev, new_ctc: r.ctc_annual, effective_from: r.effective_from,
      previous_designation: r.previous_designation_id ? L.desig[r.previous_designation_id] : undefined, new_designation: r.designation_id ? L.desig[r.designation_id] : undefined };
  }
  function issueLetter(ctx, { type, employee_id, candidate_id, extra = {}, revision }) {
    need(LETTER_TYPES[type], 'Unknown letter type');
    syncTemplates();
    if (REVISION_LETTERS[type] && employee_id) extra = { ...revisionExtra(employee_id, revision), ...extra };
    const tpl = S.find('letter_templates', { type, active: true }) || DEFAULT_TEMPLATES.find((t) => t.type === type);
    let emp;
    if (candidate_id) {
      const c = S.get('candidates', candidate_id); if (!c) throw notFound('Candidate not found');
      const [first, ...rest] = c.name.split(' ');
      emp = expand({ id: null, first_name: first, last_name: rest.join(' '), department_id: c.department_id, designation_id: c.designation_id, location_id: c.location_id, ctc_annual: c.offered_ctc, date_of_joining: c.expected_doj, notice_days: policy().notice_days });
    } else emp = expand(getEmp(employee_id));
    const exit = employee_id ? S.list('exits', { employee_id }).filter((x) => !['withdrawn', 'rejected'].includes(x.status)).pop() : null;
    const ex = { ...extra, last_working_day: extra.last_working_day || exit?.last_working_day, resignation_date: extra.resignation_date || exit?.resignation_date };
    const ref = nextRef(type);
    const recipient = candidate_id ? [S.get('candidates', candidate_id).name, S.get('candidates', candidate_id).email].filter(Boolean) : null;
    const doc = renderLetterDoc({ template: tpl, company: company(), employee: emp, extra: ex, payrollSettings: pset(), policy: policy(), refNo: ref, date: today(), recipient });
    const row = S.insert('letters', { employee_id: employee_id || null, candidate_id: candidate_id || null, type, title: doc.title, ref_no: ref, doc, issued_by: ctx.user.id, issued_on: today() });
    audit(ctx, 'issue_letter', 'letters', row.id, `${type} for ${fullName(emp)}`);
    if (employee_id) { const u = userOfEmp(employee_id); if (u && u.id !== ctx.user.id) notify([u.id], 'New letter issued', `${doc.title} is ready to download`, 'letters'); }
    return row;
  }

  // ---------- routes ----------
  const routes = [];
  const route = (method, pattern, handler, { auth = true } = {}) => {
    const keys = []; const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method, re, keys, handler, auth });
  };
  const file = (name, mime, bytes) => ({ __file: true, name, mime, bytes });

  // Auth
  route('GET', '/health', () => ({ ok: true, time: nowIso(), today: today() }), { auth: false });
  route('POST', '/auth/login', async (ctx, { body }) => {
    const email = String(body.email || '').trim().toLowerCase();
    const u = S.find('users', { email });
    if (!u || !u.active || !(await verifyPassword(String(body.password || ''), u.password_hash))) throw new HttpError(401, 'Email or password is incorrect');
    const token = newToken();
    S.insert('sessions', { token_hash: await sha256(token), user_id: u.id, expires_at: new Date(Date.now() + 30 * 864e5).toISOString() });
    S.update('users', u.id, { last_login: nowIso() });
    audit({ user: u }, 'login', 'users', u.id);
    return { token, ...me({ user: u, emp: u.employee_id ? S.get('employees', u.employee_id) : null }) };
  }, { auth: false });
  route('POST', '/auth/logout', async (ctx) => { if (ctx.tokenHash) S.removeWhere('sessions', { token_hash: ctx.tokenHash }); return { ok: true }; });
  const me = (ctx) => {
    const c = company();
    return { user: { id: ctx.user.id, email: ctx.user.email, role: ctx.user.role, employee_id: ctx.user.employee_id }, employee: ctx.emp ? expand(ctx.emp) : null,
      company: { name: c.name, city: c.city, timezone: tz() }, policy: policy(), today: today(),
      is_manager: !!(ctx.emp && S.count('employees', { manager_id: ctx.emp.id }) > 0), unread: S.count('notifications', { user_id: ctx.user.id, read: false }) };
  };
  route('GET', '/auth/me', (ctx) => me(ctx));
  route('POST', '/auth/password', async (ctx, { body }) => {
    need(await verifyPassword(String(body.current || ''), ctx.user.password_hash), 'Current password is incorrect');
    const p = passwordProblem(body.next); need(!p, p);
    S.update('users', ctx.user.id, { password_hash: await hashPassword(body.next) });
    audit(ctx, 'change_password', 'users', ctx.user.id); return { ok: true };
  });

  // Meta and directory
  route('GET', '/meta', (ctx) => {
    const L = lookups();
    return { departments: S.list('departments', {}, { orderBy: 'name' }), designations: S.list('designations', {}, { orderBy: 'name' }), locations: S.list('locations'),
      leave_types: S.list('leave_types', { active: true }), holidays: S.list('holidays', {}, { orderBy: 'date' }), letter_types: LETTER_TYPES,
      employees: S.list('employees').filter((e) => e.status !== 'exited').map((e) => ({ id: e.id, full_name: fullName(e), emp_code: e.emp_code, designation_name: L.desig[e.designation_id] || '' })).sort((a, b) => a.full_name.localeCompare(b.full_name)) };
  });
  route('GET', '/directory', (ctx, { query }) => {
    const L = lookups(); const q = (query.q || '').toLowerCase();
    return S.list('employees').filter((e) => e.status !== 'exited').map((e) => brief(e, L)).filter((e) => !q || `${e.full_name} ${e.emp_code} ${e.designation_name} ${e.department_name}`.toLowerCase().includes(q)).sort((a, b) => a.full_name.localeCompare(b.full_name));
  });

  // Dashboard
  route('GET', '/dashboard', (ctx) => {
    const t = today(), out = { today: t, me: null, team: null, hr: null };
    if (ctx.emp) {
      const att = S.find('attendance', { employee_id: ctx.emp.id, date: t });
      out.me = { attendance: att, balances: balances(ctx.emp.id).filter((b) => !b.unlimited),
        upcoming_leave: S.list('leave_requests', { employee_id: ctx.emp.id }).filter((l) => ['approved', 'pending'].includes(l.status) && l.to_date >= t).sort((a, b) => (a.from_date > b.from_date ? 1 : -1)).slice(0, 3),
        last_payslip: S.list('payslips', { employee_id: ctx.emp.id, status: 'final' }, { orderBy: 'month', desc: true, limit: 1 })[0] || null };
    }
    out.approvals = approvalsFor(ctx).length;
    if (ctx.emp) {
      // Direct reports split into checked in and not checked in today, for the manager's home screen.
      const direct = S.list('employees').filter((e) => e.manager_id === ctx.emp.id && e.status !== 'exited' && e.date_of_joining <= t);
      if (direct.length) {
        const att = Object.fromEntries(S.list('attendance', { date: t }).map((a) => [a.employee_id, a]));
        const types = Object.fromEntries(S.list('leave_types').map((x) => [x.id, x.code]));
        const lv = S.list('leave_requests', { status: 'approved' }).filter((l) => l.from_date <= t && l.to_date >= t);
        const L = lookups(); const rows = { checked_in: [], not_checked_in: [], on_leave: [] };
        for (const e of direct) {
          const a = att[e.id]; const l = lv.find((x) => x.employee_id === e.id); const b = brief(e, L);
          if (a) rows.checked_in.push({ ...b, check_in: a.check_in, check_out: a.check_out, late_minutes: a.flags?.late_minutes || 0 });
          else if (l && l.half_day === 'none') rows.on_leave.push({ ...b, leave_code: types[l.leave_type_id] || '' });
          else rows.not_checked_in.push({ ...b, half_leave: l ? types[l.leave_type_id] || '' : '' });
        }
        const byName = (x, y) => x.full_name.localeCompare(y.full_name);
        rows.checked_in.sort((x, y) => (x.check_in > y.check_in ? 1 : -1)); rows.not_checked_in.sort(byName); rows.on_leave.sort(byName);
        out.reporters = { working_day: isWorkingDay(t), ...rows };
      }
    }
    const upcomingHol = S.list('holidays', {}, { orderBy: 'date' }).filter((h) => h.date >= t).slice(0, 4);
    out.holidays = upcomingHol;
    const scopeIds = isHR(ctx) ? null : ctx.emp ? reportIds(ctx.emp.id) : new Set();
    if (isHR(ctx) || (scopeIds && scopeIds.size)) {
      const emps = S.list('employees').filter((e) => !['exited'].includes(e.status) && e.date_of_joining <= t && (!scopeIds || scopeIds.has(e.id)));
      const att = Object.fromEntries(S.list('attendance', { date: t }).map((a) => [a.employee_id, a]));
      const onLeave = new Set(S.list('leave_requests', { status: 'approved' }).filter((l) => l.from_date <= t && l.to_date >= t).map((l) => l.employee_id));
      const working = isWorkingDay(t);
      const counts = { total: emps.length, wfh: 0, leave: 0, not_in: 0 };
      const notIn = [];
      for (const e of emps) { const a = att[e.id]; if (a) counts.wfh++; else if (onLeave.has(e.id)) counts.leave++; else if (working) { counts.not_in++; notIn.push(fullName(e)); } }
      out.team = { counts, not_in: notIn.slice(0, 8), working_day: working };
    }
    if (isHR(ctx)) {
      const all = S.list('employees'); const L = lookups(); const in30 = addDays(t, 30); const mm = t.slice(5, 7);
      out.hr = {
        headcount: Object.fromEntries(['onboarding', 'probation', 'active', 'notice', 'exited'].map((s) => [s, all.filter((e) => e.status === s).length])),
        probation_due: all.filter((e) => e.status === 'probation' && e.probation_end && e.probation_end <= in30).map((e) => ({ ...brief(e, L), probation_end: e.probation_end })),
        birthdays: all.filter((e) => e.status !== 'exited' && e.dob && e.dob.slice(5, 7) === mm).map((e) => ({ id: e.id, full_name: fullName(e), day: e.dob.slice(8, 10) })).sort((a, b) => (a.day > b.day ? 1 : -1)),
        anniversaries: all.filter((e) => e.status !== 'exited' && e.date_of_joining && e.date_of_joining.slice(5, 7) === mm && e.date_of_joining.slice(0, 4) < t.slice(0, 4)).map((e) => ({ id: e.id, full_name: fullName(e), years: Number(t.slice(0, 4)) - Number(e.date_of_joining.slice(0, 4)), day: e.date_of_joining.slice(8, 10) })),
        open_exits: S.list('exits').filter((x) => ['submitted', 'approved', 'clearance'].includes(x.status)).length,
        candidates: S.list('candidates').filter((c) => ['offer_draft', 'offer_sent', 'accepted'].includes(c.status)).length,
        onboarding_open: new Set(S.list('onboarding_tasks', { done: false }).map((x) => x.employee_id)).size,
        last_run: S.list('payroll_runs', {}, { orderBy: 'month', desc: true, limit: 1 })[0] || null,
        by_department: Object.entries(all.filter((e) => e.status !== 'exited').reduce((m, e) => { const k = L.dept[e.department_id] || 'Unassigned'; m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]),
      };
    }
    return out;
  });

  // Employees
  route('GET', '/employees', (ctx, { query }) => {
    const L = lookups(); let rows = S.list('employees');
    if (!isHR(ctx)) { const ids = ctx.emp ? reportIds(ctx.emp.id) : new Set(); rows = rows.filter((e) => ids.has(e.id)); }
    if (query.status) rows = rows.filter((e) => query.status.split(',').includes(e.status)); else rows = rows.filter((e) => e.status !== 'exited');
    if (query.q) { const q = query.q.toLowerCase(); rows = rows.filter((e) => `${fullName(e)} ${e.emp_code} ${e.email}`.toLowerCase().includes(q)); }
    return rows.map((e) => ({ ...brief(e, L), ctc_annual: isHR(ctx) ? e.ctc_annual : undefined, probation_end: e.probation_end, exit_date: e.exit_date })).sort((a, b) => (a.emp_code > b.emp_code ? 1 : -1));
  });
  const nextEmpCode = () => { const nums = S.list('employees').map((e) => Number(String(e.emp_code || '').replace(/\D/g, '')) || 0); return 'EMP' + String(Math.max(1000, ...nums) + 1); };
  function createEmployee(ctx, b) {
    need(b.first_name && b.date_of_joining, 'First name and date of joining are needed');
    if (b.email) need(!S.find('employees', { email: b.email.toLowerCase() }), 'An employee with this email already exists');
    const P = policy(); const noProbation = ['intern', 'contract'].includes(b.employment_type);
    const row = {};
    for (const k of HR_EDITABLE) if (b[k] !== undefined) row[k] = b[k];
    Object.assign(row, { emp_code: b.emp_code || nextEmpCode(), email: (b.email || '').toLowerCase() || null, employment_type: b.employment_type || 'full_time', work_mode: 'remote',
      status: b.status || (noProbation ? 'active' : 'probation'), probation_end: noProbation ? null : (b.probation_end || addDays(addMonthsToDate(b.date_of_joining, P.probation_months), -1)),
      notice_days: b.notice_days || P.notice_days, ctc_annual: Number(b.ctc_annual) || 0, tax_regime: b.tax_regime || pset().tds.default_regime, bank: b.bank || {}, emergency_contact: b.emergency_contact || {} });
    if (row.aadhaar_last4) row.aadhaar_last4 = String(row.aadhaar_last4).replace(/\D/g, '').slice(-4);
    const e = S.insert('employees', row);
    if (e.ctc_annual) S.insert('salary_revisions', { employee_id: e.id, effective_from: e.date_of_joining, ctc_annual: e.ctc_annual, reason: 'Joining', by_user: ctx.user.id });
    ONBOARDING_CHECKLIST.forEach(([title, owner], i) => S.insert('onboarding_tasks', { employee_id: e.id, title, category: owner, owner, due_date: addDays(e.date_of_joining, owner === 'employee' ? 7 : 3), done: false, sort: i }));
    audit(ctx, 'create', 'employees', e.id, fullName(e));
    return e;
  }
  route('POST', '/employees', async (ctx, { body }) => {
    requireHR(ctx);
    const e = createEmployee(ctx, body);
    let login = null;
    if (body.create_login && e.email) login = await createLogin(ctx, e, body.role || 'employee', body.password);
    return { employee: expand(e), login };
  });
  async function createLogin(ctx, e, role, password) {
    need(e.email, 'Add a work email first');
    if (role === 'admin') requireAdmin(ctx);
    const pw = password || ('Tk' + uid().slice(0, 8) + '9');
    const p = passwordProblem(pw); need(!p, p);
    const existing = S.find('users', { email: e.email });
    if (existing && existing.employee_id !== e.id) throw bad('Another login already uses this email');
    const hash = await hashPassword(pw);
    const u = existing ? S.update('users', existing.id, { password_hash: hash, role, active: true }) : S.insert('users', { email: e.email, password_hash: hash, role, employee_id: e.id, active: true });
    audit(ctx, existing ? 'reset_login' : 'create_login', 'users', u.id, e.email);
    return { email: u.email, role: u.role, temporary_password: pw };
  }
  route('GET', '/employees/:id', (ctx, { params }) => {
    requireSee(ctx, params.id); const e = expand(getEmp(params.id));
    const out = { employee: sanitize(e, ctx) };
    const self = ctx.emp && ctx.emp.id === e.id;
    if (isHR(ctx) || self) {
      out.structure = e.ctc_annual ? salaryStructure(e.ctc_annual, pset(), e.salary_overrides || {}) : null;
      out.revisions = S.list('salary_revisions', { employee_id: e.id }, { orderBy: 'effective_from', desc: true });
      out.assets = S.list('assets', { employee_id: e.id });
      const u = userOfEmp(e.id); out.login = u ? { email: u.email, role: u.role, active: u.active, last_login: u.last_login } : null;
    }
    out.documents = S.list('documents', { employee_id: e.id }).map(({ data, ...d }) => d);
    out.onboarding = S.list('onboarding_tasks', { employee_id: e.id }, { orderBy: 'sort' });
    out.exit = S.list('exits', { employee_id: e.id }, { orderBy: 'created_at', desc: true })[0] || null;
    out.reports = S.list('employees', { manager_id: e.id }).filter((x) => x.status !== 'exited').map((x) => brief(x));
    return out;
  });
  route('PUT', '/employees/:id', (ctx, { params, body }) => {
    const e = getEmp(params.id); const self = ctx.emp && ctx.emp.id === e.id;
    if (!isHR(ctx) && !self) throw forbidden();
    const allowed = isHR(ctx) ? HR_EDITABLE : SELF_EDITABLE;
    const patch = {}; for (const k of allowed) if (body[k] !== undefined) patch[k] = body[k];
    if (patch.email) patch.email = patch.email.toLowerCase();
    if (patch.aadhaar_last4) patch.aadhaar_last4 = String(patch.aadhaar_last4).replace(/\D/g, '').slice(-4);
    if (patch.manager_id === e.id) throw bad('An employee cannot report to themselves');
    if (patch.manager_id) checkManager(e.id, patch.manager_id);
    const u = S.update('employees', e.id, patch);
    if (patch.email) { const login = userOfEmp(e.id); if (login) S.update('users', login.id, { email: patch.email }); }
    audit(ctx, 'update', 'employees', e.id, Object.keys(patch).join(', '));
    if (!isHR(ctx) && patch.bank) notify(hrUserIds(), 'Bank details changed', `${fullName(e)} updated their bank account. Please verify before the next payroll.`, 'employees');
    return { employee: expand(u) };
  });
  const cleanOverrides = (o = {}) => {
    const out = {};
    if (o.basic_pct_of_ctc !== undefined && o.basic_pct_of_ctc !== '' && o.basic_pct_of_ctc !== null) { const v = Number(o.basic_pct_of_ctc); need(v >= 10 && v <= 80, 'Basic should be between 10% and 80% of CTC'); out.basic_pct_of_ctc = v; }
    if (o.hra_pct_of_basic !== undefined && o.hra_pct_of_basic !== '' && o.hra_pct_of_basic !== null) { const v = Number(o.hra_pct_of_basic); need(v >= 0 && v <= 60, 'HRA should be between 0% and 60% of basic'); out.hra_pct_of_basic = v; }
    const al = (o.allowances || []).filter((a) => a && a.label && Number(a.amount) > 0).map((a) => ({ label: String(a.label).slice(0, 60), amount: Math.round(Number(a.amount)) }));
    if (al.length) out.allowances = al;
    return out;
  };
  route('POST', '/salary/preview', (ctx, { body }) => { requireHR(ctx); return salaryStructure(Number(body.ctc) || 0, pset(), cleanOverrides(body.salary_overrides || {})); });
  route('GET', '/salary/preview', (ctx, { query }) => { requireHR(ctx); return salaryStructure(Number(query.ctc) || 0, pset(), cleanOverrides({ basic_pct_of_ctc: query.basic_pct, hra_pct_of_basic: query.hra_pct })); });
  route('GET', '/salary/packages', (ctx) => {
    requireHR(ctx); const L = lookups();
    return S.list('employees').filter((e) => e.status !== 'exited').map((e) => {
      const st = e.ctc_annual ? salaryStructure(e.ctc_annual, pset(), e.salary_overrides || {}) : null;
      const last = S.list('salary_revisions', { employee_id: e.id }, { orderBy: 'effective_from', desc: true })[0];
      const o = e.salary_overrides || {};
      return { id: e.id, emp_code: e.emp_code, full_name: fullName(e), designation_name: L.desig[e.designation_id] || '', department_name: L.dept[e.department_id] || '',
        ctc_annual: e.ctc_annual || 0, gross_monthly: st ? st.gross : 0,
        custom: !!(o.basic_pct_of_ctc || o.hra_pct_of_basic !== undefined || (o.allowances || []).length), last_revised: last ? last.effective_from : null };
    }).sort((a, b) => a.full_name.localeCompare(b.full_name));
  });
  // Salary package changes. kind: increment, annual_raise, promotion or correction (package edit with no letter).
  route('POST', '/employees/:id/salary', (ctx, { params, body }) => {
    requireHR(ctx); const e = getEmp(params.id); const ctc = Number(body.ctc_annual); need(ctc > 0, 'Enter the annual CTC');
    const kind = body.kind || 'correction'; need(['increment', 'annual_raise', 'promotion', 'correction'].includes(kind), 'Unknown change type');
    const eff = body.effective_from || today();
    let desig = null;
    if (kind === 'promotion') { need(body.designation_id, 'Choose the new designation'); need(S.get('designations', body.designation_id), 'Designation not found'); need(body.designation_id !== e.designation_id, 'Choose a designation different from the current one'); desig = body.designation_id; }
    if (kind === 'increment' || kind === 'annual_raise') need(ctc > (e.ctc_annual || 0), 'The new CTC should be higher than the current CTC');
    const overrides = body.salary_overrides !== undefined ? cleanOverrides(body.salary_overrides) : undefined;
    const label = { increment: 'Yearly increment', annual_raise: 'Annual raise', promotion: 'Promotion', correction: 'Package update' }[kind];
    let rev, letter = null;
    S.tx(() => {
      rev = S.insert('salary_revisions', { employee_id: e.id, effective_from: eff, ctc_annual: ctc, reason: body.reason || label, by_user: ctx.user.id, kind, previous_ctc: e.ctc_annual || 0, designation_id: desig, previous_designation_id: desig ? e.designation_id : null });
      const patch = { ctc_annual: ctc }; if (overrides !== undefined) patch.salary_overrides = overrides; if (desig) patch.designation_id = desig;
      S.update('employees', e.id, patch);
    });
    audit(ctx, 'salary_revision', 'employees', e.id, `${label}: ${inr(e.ctc_annual)} to ${inr(ctc)}`);
    if (REVISION_LETTERS[kind] && body.issue_letter !== false) { letter = issueLetter(ctx, { type: kind, employee_id: e.id, revision: rev }); S.update('salary_revisions', rev.id, { letter_id: letter.id }); }
    const u = userOfEmp(e.id);
    if (u && ctc !== e.ctc_annual) notify([u.id], kind === 'promotion' ? 'Congratulations on your promotion' : 'Salary revised', `Your annual CTC is now ${inr(ctc)} from ${eff}.${letter ? ' Your letter is in Letters.' : ''}`, 'profile');
    return { ok: true, revision: rev, letter: letter ? { id: letter.id, title: letter.title } : null };
  });
  route('POST', '/employees/:id/login', async (ctx, { params, body }) => { requireHR(ctx); return createLogin(ctx, getEmp(params.id), body.role || 'employee', body.password); });
  route('POST', '/employees/:id/confirm', (ctx, { params, body }) => {
    requireHR(ctx); const e = getEmp(params.id); need(e.status === 'probation', 'This employee is not on probation');
    const d = body.confirmation_date || today();
    S.update('employees', e.id, { status: 'active', confirmation_date: d }); audit(ctx, 'confirm', 'employees', e.id);
    let letter = null; if (body.issue_letter !== false) letter = issueLetter(ctx, { type: 'confirmation', employee_id: e.id });
    return { ok: true, letter };
  });
  route('POST', '/employees/:id/extend-probation', (ctx, { params, body }) => {
    requireHR(ctx); const e = getEmp(params.id); need(e.status === 'probation', 'This employee is not on probation');
    const end = addDays(addMonthsToDate(addDays(e.probation_end || today(), 1), Number(body.months) || 3), -1);
    S.update('employees', e.id, { probation_end: end }); audit(ctx, 'extend_probation', 'employees', e.id, end);
    const u = userOfEmp(e.id); if (u) notify([u.id], 'Probation extended', `Your probation now ends on ${end}.`, 'profile');
    return { ok: true, probation_end: end };
  });

  // Documents and assets
  route('POST', '/employees/:id/documents', (ctx, { params, body }) => {
    const e = getEmp(params.id); if (!isHR(ctx) && !(ctx.emp && ctx.emp.id === e.id)) throw forbidden();
    need(body.name && body.data, 'Choose a file'); const size = Math.round(body.data.length * 0.75); need(size <= 5 * 1024 * 1024, 'Files must be 5 MB or smaller');
    const d = S.insert('documents', { employee_id: e.id, doc_type: body.doc_type || 'other', name: body.name, mime: body.mime || 'application/octet-stream', size, data: body.data, verified: false, uploaded_by: ctx.user.id });
    audit(ctx, 'upload', 'documents', d.id, body.name);
    if (!isHR(ctx)) notify(hrUserIds(), 'Document uploaded', `${fullName(e)} uploaded ${body.name}`, 'employees');
    const { data, ...meta } = d; return meta;
  });
  route('GET', '/documents/:id/file', (ctx, { params }) => {
    const d = S.get('documents', params.id); if (!d) throw notFound(); requireSee(ctx, d.employee_id);
    const bin = typeof atob === 'function' ? Uint8Array.from(atob(d.data), (c) => c.charCodeAt(0)) : null;
    return file(d.name, d.mime, bin);
  });
  route('PUT', '/documents/:id/verify', (ctx, { params, body }) => { requireHR(ctx); S.update('documents', params.id, { verified: body.verified !== false }); return { ok: true }; });
  route('DELETE', '/documents/:id', (ctx, { params }) => {
    const d = S.get('documents', params.id); if (!d) throw notFound();
    if (!isHR(ctx) && !(ctx.emp && ctx.emp.id === d.employee_id && !d.verified)) throw forbidden(); S.remove('documents', d.id); audit(ctx, 'delete', 'documents', d.id, d.name); return { ok: true };
  });
  route('POST', '/employees/:id/assets', (ctx, { params, body }) => { requireHR(ctx); need(body.name, 'Name the asset'); return S.insert('assets', { employee_id: params.id, name: body.name, tag: body.tag || '', issued_on: body.issued_on || today(), returned_on: null }); });
  route('PUT', '/assets/:id/return', (ctx, { params }) => { requireHR(ctx); return S.update('assets', params.id, { returned_on: today() }); });
  route('DELETE', '/assets/:id', (ctx, { params }) => { requireHR(ctx); S.remove('assets', params.id); return { ok: true }; });

  // Onboarding
  route('GET', '/candidates', (ctx) => { requireHR(ctx); const L = lookups(); return S.list('candidates', {}, { orderBy: 'created_at', desc: true }).map((c) => ({ ...c, designation_name: L.desig[c.designation_id] || '', department_name: L.dept[c.department_id] || '', letters: S.list('letters', { candidate_id: c.id }).map((l) => ({ id: l.id, title: l.title, type: l.type })) })); });
  route('POST', '/candidates', (ctx, { body }) => { requireHR(ctx); need(body.name, 'Enter the candidate name'); const c = S.insert('candidates', { ...pick(body, ['name', 'email', 'phone', 'designation_id', 'department_id', 'location_id', 'manager_id', 'offered_ctc', 'expected_doj', 'notes', 'employment_type']), offered_ctc: Number(body.offered_ctc) || 0, status: 'offer_draft' }); audit(ctx, 'create', 'candidates', c.id, c.name); return c; });
  route('PUT', '/candidates/:id', (ctx, { params, body }) => { requireHR(ctx); const patch = pick(body, ['name', 'email', 'phone', 'designation_id', 'department_id', 'location_id', 'manager_id', 'offered_ctc', 'expected_doj', 'notes', 'status', 'employment_type']); if (patch.offered_ctc !== undefined) patch.offered_ctc = Number(patch.offered_ctc) || 0; return S.update('candidates', params.id, patch); });
  route('DELETE', '/candidates/:id', (ctx, { params }) => { requireHR(ctx); const c = S.get('candidates', params.id); need(c && c.status !== 'joined', 'A candidate who has joined cannot be removed'); S.remove('candidates', c.id); return { ok: true }; });
  route('POST', '/candidates/:id/offer', (ctx, { params }) => {
    requireHR(ctx); const c = S.get('candidates', params.id); if (!c) throw notFound(); need(c.offered_ctc > 0 && c.expected_doj && c.designation_id, 'Add the role, CTC and joining date first');
    const l = issueLetter(ctx, { type: 'offer', candidate_id: c.id }); S.update('candidates', c.id, { status: 'offer_sent' }); return { letter: l };
  });
  route('POST', '/candidates/:id/status', (ctx, { params, body }) => { requireHR(ctx); need(['accepted', 'declined', 'offer_sent', 'offer_draft'].includes(body.status), 'Unknown status'); return S.update('candidates', params.id, { status: body.status }); });
  route('POST', '/candidates/:id/join', async (ctx, { params, body }) => {
    requireHR(ctx); const c = S.get('candidates', params.id); if (!c) throw notFound(); need(c.status !== 'joined', 'Already joined');
    const [first, ...rest] = c.name.split(' ');
    const e = createEmployee(ctx, { first_name: first, last_name: rest.join(' '), email: body.email || c.email, personal_email: c.email, phone: c.phone, department_id: c.department_id, designation_id: c.designation_id, location_id: c.location_id, manager_id: c.manager_id, ctc_annual: c.offered_ctc, date_of_joining: body.date_of_joining || c.expected_doj || today(), employment_type: c.employment_type || 'full_time', gender: body.gender });
    S.update('candidates', c.id, { status: 'joined', employee_id: e.id });
    for (const l of S.list('letters', { candidate_id: c.id })) S.update('letters', l.id, { employee_id: e.id });
    let login = null; if (body.create_login !== false && e.email) login = await createLogin(ctx, e, 'employee');
    if (body.issue_appointment !== false) issueLetter(ctx, { type: 'appointment', employee_id: e.id });
    const m = e.manager_id && userOfEmp(e.manager_id); if (m) notify([m.id], 'New team member', `${fullName(e)} joins your team on ${e.date_of_joining}.`, 'team');
    return { employee: expand(e), login };
  });
  route('GET', '/onboarding', (ctx) => {
    requireHR(ctx); const L = lookups(); const tasks = S.list('onboarding_tasks');
    const by = {}; for (const t of tasks) (by[t.employee_id] ||= []).push(t);
    return Object.entries(by).map(([id, ts]) => { const e = S.get('employees', id); return e && { employee: brief(e, L), total: ts.length, done: ts.filter((t) => t.done).length, overdue: ts.filter((t) => !t.done && t.due_date < today()).length }; }).filter((x) => x && x.done < x.total).sort((a, b) => (a.employee.date_of_joining < b.employee.date_of_joining ? 1 : -1));
  });
  route('POST', '/employees/:id/onboarding-tasks', (ctx, { params, body }) => { requireHR(ctx); need(body.title, 'Name the task'); return S.insert('onboarding_tasks', { employee_id: params.id, title: body.title, category: body.owner || 'hr', owner: body.owner || 'hr', due_date: body.due_date || addDays(today(), 7), done: false, sort: 99 }); });
  route('PUT', '/onboarding-tasks/:id', (ctx, { params, body }) => {
    const t = S.get('onboarding_tasks', params.id); if (!t) throw notFound();
    const self = ctx.emp && ctx.emp.id === t.employee_id; const mgr = ctx.emp && getEmp(t.employee_id).manager_id === ctx.emp.id;
    if (!isHR(ctx) && !(self && t.owner === 'employee') && !(mgr && t.owner === 'manager')) throw forbidden();
    return S.update('onboarding_tasks', t.id, { done: !!body.done, done_at: body.done ? nowIso() : null, done_by: body.done ? ctx.user.id : null });
  });

  // Attendance
  route('GET', '/attendance/today', (ctx) => {
    need(ctx.emp, 'No employee profile linked to this login'); const t = today(), e = ctx.emp;
    return { date: t, record: S.find('attendance', { employee_id: e.id, date: t }), working_day: isWorkingDay(t), holiday: holidaysMap()[t] || null,
      on_leave: S.list('leave_requests', { employee_id: e.id, status: 'approved' }).some((l) => l.from_date <= t && l.to_date >= t && l.half_day === 'none'),
      policy: policy() };
  });
  route('POST', '/attendance/check-in', (ctx, { body }) => {
    need(ctx.emp, 'No employee profile linked to this login'); const e = ctx.emp, P = policy(), t = today();
    need(!S.find('attendance', { employee_id: e.id, date: t }), 'You have already checked in today');
    // Fully work from home: every check in is work from home. Office and work from home: the person picks Office, Work from home or Field.
    const hybrid = P.work_mode === 'office_and_wfh';
    const mode = !hybrid ? 'wfh' : (['office', 'wfh', 'field'].includes(body.mode) ? body.mode : 'office');
    if (mode === 'field') need(P.allow_field !== false, 'Field check in is turned off for your company');
    const hasLoc = Number.isFinite(Number(body.lat)) && Number.isFinite(Number(body.lng)) && body.lat !== null && body.lat !== '';
    if (P.require_location && body.source === 'app') need(hasLoc, 'Turn on location to check in');
    const flags = {}; const dist = null;
    const now = new Date(); const lateBy = Math.round((now - new Date(localToIsoSafe(t, P.shift_start))) / 60000) - P.grace_minutes; if (lateBy > 0) flags.late_minutes = lateBy;
    const rec = S.insert('attendance', { employee_id: e.id, date: t, check_in: now.toISOString(), mode, in_lat: hasLoc ? +body.lat : null, in_lng: hasLoc ? +body.lng : null, in_accuracy: body.accuracy ? +body.accuracy : null, in_distance_m: dist, source: body.source || 'web', note: body.note || '', flags });
    return rec;
  });
  const localToIsoSafe = (d, hhmm) => { try { const g = new Date(`${d}T${hhmm}:00Z`); const off = tzOffsetMs(g); return new Date(g.getTime() - off).toISOString(); } catch { return `${d}T${hhmm}:00Z`; } };
  const tzOffsetMs = (g) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz(), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(g).map((x) => [x.type, x.value])); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - g.getTime(); };
  route('POST', '/attendance/check-out', (ctx, { body }) => {
    need(ctx.emp, 'No employee profile linked to this login'); const t = today();
    const rec = S.find('attendance', { employee_id: ctx.emp.id, date: t }); need(rec, 'Check in first'); need(!rec.check_out, 'You have already checked out today');
    const now = new Date(); const mins = Math.round((now - new Date(rec.check_in)) / 60000);
    return S.update('attendance', rec.id, { check_out: now.toISOString(), worked_minutes: mins, out_lat: body.lat != null ? +body.lat : null, out_lng: body.lng != null ? +body.lng : null });
  });
  route('GET', '/attendance/month', (ctx, { query }) => {
    const id = myEmpId(ctx, query); const month = query.month || today().slice(0, 7);
    const days = monthDays(id, month); return { employee: brief(getEmp(id)), month, days, summary: monthSummary(days) };
  });
  route('GET', '/attendance/daily', (ctx, { query }) => {
    const date = query.date || today(); const L = lookups();
    let emps = S.list('employees').filter((e) => e.status !== 'exited' && e.date_of_joining <= date);
    if (!isHR(ctx)) { const ids = ctx.emp ? reportIds(ctx.emp.id) : new Set(); emps = emps.filter((e) => ids.has(e.id)); }
    const att = Object.fromEntries(S.list('attendance', { date }).map((a) => [a.employee_id, a]));
    const lv = S.list('leave_requests', { status: 'approved' }).filter((l) => l.from_date <= date && l.to_date >= date);
    const types = Object.fromEntries(S.list('leave_types').map((x) => [x.id, x.code]));
    const working = isWorkingDay(date);
    return { date, working_day: working, rows: emps.map((e) => { const a = att[e.id]; const l = lv.find((x) => x.employee_id === e.id); return { employee: brief(e, L), attendance: a || null, leave: l ? { code: types[l.leave_type_id], half: l.half_day } : null, status: a ? 'wfh' : l ? 'leave' : working ? (date < today() ? 'absent' : 'not_in') : 'off' }; }).sort((a, b) => a.employee.full_name.localeCompare(b.employee.full_name)) };
  });

  // Attendance correction requests
  function requestRoutes(kind, table, onApprove) {
    route('GET', `/${kind}`, (ctx, { query }) => {
      const L = lookups(); let rows = S.list(table, {}, { orderBy: 'created_at', desc: true });
      if (query.scope === 'mine' || !query.scope) rows = rows.filter((r) => ctx.emp && r.employee_id === ctx.emp.id);
      else if (query.scope === 'team') rows = rows.filter((r) => canApprove(ctx, r.employee_id) && (!ctx.emp || r.employee_id !== ctx.emp.id));
      else requireHR(ctx);
      if (query.status) rows = rows.filter((r) => r.status === query.status);
      return rows.slice(0, 200).map((r) => ({ ...r, employee: brief(getEmp(r.employee_id), L), approver_name: r.approver_id ? fullName(S.get('employees', S.get('users', r.approver_id)?.employee_id)) || 'HR' : '' }));
    });
    route('POST', `/${kind}/:id/decision`, (ctx, { params, body }) => {
      const r = S.get(table, params.id); if (!r) throw notFound(); need(r.status === 'pending', 'This request has already been decided');
      if (!canApprove(ctx, r.employee_id)) throw forbidden('You cannot approve this request');
      const status = body.approve ? 'approved' : 'rejected';
      const u = S.update(table, r.id, { status, approver_id: ctx.user.id, decided_at: nowIso(), comment: body.comment || '' });
      if (body.approve && onApprove) onApprove(u, ctx);
      const owner = userOfEmp(r.employee_id); if (owner) notify([owner.id], `Attendance correction ${status}`, body.comment || `Your request for ${r.date} was ${status}.`, 'attendance');
      audit(ctx, status, table, r.id); return u;
    });
    route('POST', `/${kind}/:id/cancel`, (ctx, { params }) => {
      const r = S.get(table, params.id); if (!r) throw notFound();
      need((ctx.emp && ctx.emp.id === r.employee_id) || isHR(ctx), 'You cannot cancel this request'); need(r.status === 'pending' || isHR(ctx), 'Only pending requests can be cancelled');
      return S.update(table, r.id, { status: 'cancelled' });
    });
  }
  requestRoutes('regularizations', 'regularizations', (r) => {
    const P = policy(); const ci = localToIsoSafe(r.date, r.check_in || P.shift_start); const co = r.check_out ? localToIsoSafe(r.date, r.check_out) : null;
    const mins = co ? Math.round((new Date(co) - new Date(ci)) / 60000) : null; const ex = S.find('attendance', { employee_id: r.employee_id, date: r.date });
    const row = { check_in: ci, check_out: co, worked_minutes: mins, mode: 'wfh', source: 'regularized', note: r.reason };
    if (ex) S.update('attendance', ex.id, row); else S.insert('attendance', { ...row, employee_id: r.employee_id, date: r.date, flags: {} });
  });
  route('POST', '/regularizations', (ctx, { body }) => {
    need(ctx.emp, 'No employee profile linked to this login'); need(body.date && body.check_in && body.reason, 'Date, check in time and reason are needed'); need(body.date <= today(), 'You can only correct past days');
    const r = S.insert('regularizations', { employee_id: ctx.emp.id, date: body.date, check_in: body.check_in, check_out: body.check_out || null, mode: 'wfh', reason: body.reason, status: 'pending' });
    notify(approverUsers(ctx.emp.id), 'Attendance correction', `${fullName(ctx.emp)} asked to correct ${body.date}`, 'approvals'); return r;
  });

  // Leave
  route('GET', '/leave/balances', (ctx, { query }) => balances(myEmpId(ctx, query), query.year));
  route('GET', '/leave/requests', (ctx, { query }) => {
    const L = lookups(); const types = Object.fromEntries(S.list('leave_types').map((x) => [x.id, x]));
    let rows = S.list('leave_requests', {}, { orderBy: 'from_date', desc: true });
    if (query.employee_id) { requireSee(ctx, query.employee_id); rows = rows.filter((r) => r.employee_id === query.employee_id); }
    else if (query.scope === 'team') rows = rows.filter((r) => canApprove(ctx, r.employee_id) && (!ctx.emp || r.employee_id !== ctx.emp.id));
    else if (query.scope === 'all') requireHR(ctx);
    else rows = rows.filter((r) => ctx.emp && r.employee_id === ctx.emp.id);
    if (query.status) rows = rows.filter((r) => r.status === query.status);
    return rows.slice(0, 300).map((r) => ({ ...r, type: types[r.leave_type_id] ? { code: types[r.leave_type_id].code, name: types[r.leave_type_id].name, color: types[r.leave_type_id].color } : null, employee: brief(getEmp(r.employee_id), L) }));
  });
  route('POST', '/leave/requests', (ctx, { body }) => {
    const empId = body.employee_id && isHR(ctx) ? body.employee_id : ctx.emp?.id; need(empId, 'No employee profile linked to this login');
    const lt = S.get('leave_types', body.leave_type_id); need(lt && lt.active, 'Choose a leave type');
    const from = body.from_date, to = body.to_date || body.from_date; need(from && to >= from, 'Check the dates');
    need(from.slice(0, 4) === to.slice(0, 4), 'Apply separately for each calendar year');
    const half = body.half_day && body.half_day !== 'none' ? body.half_day : 'none';
    if (half !== 'none') { need(lt.allow_half_day, `${lt.name} cannot be taken as a half day`); need(from === to, 'A half day must be a single date'); }
    const days = leaveDays(from, to, half); need(days > 0, 'These dates are holidays or weekly offs');
    const overlap = S.list('leave_requests', { employee_id: empId }).find((r) => ['pending', 'approved'].includes(r.status) && r.from_date <= to && r.to_date >= from); need(!overlap, 'You already have leave on these dates');
    const bal = balances(empId, from.slice(0, 4)).find((b) => b.leave_type_id === lt.id); need(bal, 'This leave type does not apply to you');
    if (!bal.unlimited) need(bal.available - bal.pending >= days, `Only ${round2(bal.available - bal.pending)} days of ${lt.name} available`);
    const autoApprove = isHR(ctx) && body.employee_id && body.employee_id !== ctx.emp?.id;
    const r = S.insert('leave_requests', { employee_id: empId, leave_type_id: lt.id, from_date: from, to_date: to, half_day: half, days, reason: body.reason || '', status: autoApprove ? 'approved' : 'pending', approver_id: autoApprove ? ctx.user.id : null, decided_at: autoApprove ? nowIso() : null });
    if (!autoApprove) notify(approverUsers(empId), 'Leave request', `${fullName(getEmp(empId))}: ${days} day${days === 1 ? '' : 's'} of ${lt.name} from ${from}`, 'approvals');
    audit(ctx, 'apply_leave', 'leave_requests', r.id); return r;
  });
  route('POST', '/leave/requests/:id/decision', (ctx, { params, body }) => {
    const r = S.get('leave_requests', params.id); if (!r) throw notFound(); need(r.status === 'pending', 'This request has already been decided');
    if (!canApprove(ctx, r.employee_id)) throw forbidden('You cannot approve this request');
    const status = body.approve ? 'approved' : 'rejected';
    const u = S.update('leave_requests', r.id, { status, approver_id: ctx.user.id, decided_at: nowIso(), comment: body.comment || '' });
    const owner = userOfEmp(r.employee_id); if (owner) notify([owner.id], `Leave ${status}`, body.comment || `Your leave from ${r.from_date} was ${status}.`, 'leave');
    audit(ctx, status, 'leave_requests', r.id); return u;
  });
  route('POST', '/leave/requests/:id/cancel', (ctx, { params }) => {
    const r = S.get('leave_requests', params.id); if (!r) throw notFound(); const own = ctx.emp && ctx.emp.id === r.employee_id;
    need(own || isHR(ctx), 'You cannot cancel this leave'); need(['pending', 'approved'].includes(r.status), 'This leave cannot be cancelled');
    if (!isHR(ctx) && r.status === 'approved') need(r.from_date > today(), 'Ask HR to cancel leave that has started');
    const u = S.update('leave_requests', r.id, { status: 'cancelled' }); audit(ctx, 'cancel', 'leave_requests', r.id); return u;
  });
  route('POST', '/leave/adjustments', (ctx, { body }) => {
    requireHR(ctx); need(body.employee_id && body.leave_type_id && Number(body.days), 'Choose the employee, leave type and days');
    const a = S.insert('leave_adjustments', { employee_id: body.employee_id, leave_type_id: body.leave_type_id, year: Number(body.year) || Number(today().slice(0, 4)), days: Number(body.days), reason: body.reason || 'Adjustment', by_user: ctx.user.id });
    audit(ctx, 'leave_adjustment', 'employees', body.employee_id, `${body.days} days`); return a;
  });
  route('POST', '/leave/carry-forward', (ctx, { body }) => {
    requireHR(ctx); const from = Number(body.from_year) || Number(today().slice(0, 4)) - 1; const to = from + 1; let n = 0;
    const types = S.list('leave_types', { active: true }).filter((t) => t.carry_forward_max > 0);
    for (const e of S.list('employees').filter((x) => x.status !== 'exited')) {
      const bal = balances(e.id, from);
      for (const t of types) {
        if (S.list('leave_adjustments', { employee_id: e.id, leave_type_id: t.id, year: to }).some((a) => a.reason === `Carried from ${from}`)) continue;
        const b = bal.find((x) => x.leave_type_id === t.id); const carry = Math.min(t.carry_forward_max, Math.max(0, (b?.available || 0)));
        if (carry > 0) { S.insert('leave_adjustments', { employee_id: e.id, leave_type_id: t.id, year: to, days: carry, reason: `Carried from ${from}`, by_user: ctx.user.id }); n++; }
      }
    }
    audit(ctx, 'carry_forward', 'leave', String(from), `${n} balances`); return { carried: n };
  });
  route('GET', '/leave/calendar', (ctx, { query }) => {
    const month = query.month || today().slice(0, 7); const from = monthStart(month), to = monthEnd(month); const L = lookups();
    const types = Object.fromEntries(S.list('leave_types').map((x) => [x.id, x]));
    const ids = isHR(ctx) ? null : new Set([...(ctx.emp ? reportIds(ctx.emp.id) : []), ...(ctx.emp ? [ctx.emp.id] : []), ...(ctx.emp?.manager_id ? S.list('employees', { manager_id: ctx.emp.manager_id }).map((x) => x.id) : [])]);
    const inScope = (id) => !ids || ids.has(id);
    const lv = S.list('leave_requests', { status: 'approved' }).filter((l) => l.from_date <= to && l.to_date >= from && inScope(l.employee_id)).map((l) => ({ kind: 'leave', from: l.from_date, to: l.to_date, half: l.half_day, code: types[l.leave_type_id]?.code, color: types[l.leave_type_id]?.color, name: L.emp[l.employee_id] }));
    return { month, items: [...lv], holidays: S.list('holidays').filter((h) => h.date >= from && h.date <= to) };
  });
  route('GET', '/holidays', () => S.list('holidays', {}, { orderBy: 'date' }));
  route('POST', '/holidays', (ctx, { body }) => { requireHR(ctx); need(body.date && body.name, 'Date and name are needed'); return S.insert('holidays', { date: body.date, name: body.name, optional: !!body.optional }); });
  route('DELETE', '/holidays/:id', (ctx, { params }) => { requireHR(ctx); S.remove('holidays', params.id); return { ok: true }; });

  // Approvals inbox
  function approvalsFor(ctx) {
    const L = lookups(); const types = Object.fromEntries(S.list('leave_types').map((x) => [x.id, x]));
    const mine = (r) => canApprove(ctx, r.employee_id) && !(ctx.emp && r.employee_id === ctx.emp.id);
    const out = [];
    for (const r of S.list('leave_requests', { status: 'pending' }).filter(mine)) out.push({ kind: 'leave', id: r.id, employee: brief(getEmp(r.employee_id), L), title: `${r.days} day${r.days === 1 ? '' : 's'} ${types[r.leave_type_id]?.name || 'leave'}`, dates: r.from_date === r.to_date ? r.from_date : `${r.from_date} to ${r.to_date}`, half_day: r.half_day, reason: r.reason, created_at: r.created_at, balance: balances(r.employee_id, r.from_date.slice(0, 4)).find((b) => b.leave_type_id === r.leave_type_id) });
    for (const r of S.list('regularizations', { status: 'pending' }).filter(mine)) out.push({ kind: 'regularizations', id: r.id, employee: brief(getEmp(r.employee_id), L), title: `Attendance correction ${r.check_in}${r.check_out ? ' to ' + r.check_out : ''}`, dates: r.date, reason: r.reason, created_at: r.created_at });
    for (const x of S.list('exits', { status: 'submitted' }).filter(mine)) out.push({ kind: 'exit', id: x.id, employee: brief(getEmp(x.employee_id), L), title: 'Resignation', dates: `Last day requested ${x.last_working_day}`, reason: x.reason, created_at: x.created_at });
    return out.sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
  }
  route('GET', '/approvals', (ctx) => approvalsFor(ctx));

  // Payroll
  route('GET', '/payroll/runs', (ctx) => { requireHR(ctx); return S.list('payroll_runs', {}, { orderBy: 'month', desc: true }); });
  route('POST', '/payroll/runs', (ctx, { body }) => {
    requireHR(ctx); const month = body.month; need(/^\d{4}-\d{2}$/.test(month || ''), 'Choose a month');
    need(!S.find('payroll_runs', { month }), 'A payroll run for this month already exists');
    const run = S.insert('payroll_runs', { month, status: 'draft', totals: {} }); computeRun(run); audit(ctx, 'create', 'payroll_runs', run.id, month);
    return S.get('payroll_runs', run.id);
  });
  route('GET', '/payroll/runs/:id', (ctx, { params }) => {
    requireHR(ctx); const run = S.get('payroll_runs', params.id); if (!run) throw notFound(); const L = lookups();
    return { run, payslips: S.list('payslips', { run_id: run.id }).map((p) => ({ ...p, employee: brief(getEmp(p.employee_id), L) })).sort((a, b) => (a.employee.emp_code > b.employee.emp_code ? 1 : -1)) };
  });
  route('POST', '/payroll/runs/:id/recompute', (ctx, { params }) => { requireHR(ctx); const run = S.get('payroll_runs', params.id); need(run && run.status === 'draft', 'Only a draft run can be recalculated'); computeRun(run); return S.get('payroll_runs', run.id); });
  route('PUT', '/payslips/:id/adjustments', (ctx, { params, body }) => {
    requireHR(ctx); const p = S.get('payslips', params.id); need(p && p.status === 'draft', 'Only draft payslips can be changed');
    const adj = (body.adjustments || []).filter((a) => a.label && Number(a.amount) > 0).map((a) => ({ label: String(a.label).slice(0, 60), type: a.type === 'deduction' ? 'deduction' : 'earning', amount: Number(a.amount) }));
    const slip = slipFor(getEmp(p.employee_id), p.month, adj); S.update('payslips', p.id, slip); S.update('payroll_runs', p.run_id, { totals: runTotals(p.run_id) }); return S.get('payslips', p.id);
  });
  route('POST', '/payroll/runs/:id/finalize', (ctx, { params }) => {
    requireHR(ctx); const run = S.get('payroll_runs', params.id); need(run && run.status === 'draft', 'This run is not a draft');
    const earlier = S.list('payroll_runs', { status: 'draft' }).filter((r) => r.month < run.month); need(!earlier.length, `Finalise ${earlier[0]?.month} first`);
    computeRun(run);
    S.tx(() => { for (const p of S.list('payslips', { run_id: run.id })) S.update('payslips', p.id, { status: 'final' }); S.update('payroll_runs', run.id, { status: 'finalized', finalized_at: nowIso(), finalized_by: ctx.user.id, totals: runTotals(run.id) }); });
    notify(S.list('payslips', { run_id: run.id }).map((p) => userOfEmp(p.employee_id)?.id), 'Payslip ready', `Your payslip for ${monthLabel(run.month)} is ready.`, 'payslips');
    audit(ctx, 'finalize', 'payroll_runs', run.id, run.month); return S.get('payroll_runs', run.id);
  });
  route('POST', '/payroll/runs/:id/reopen', (ctx, { params }) => {
    requireAdmin(ctx); const run = S.get('payroll_runs', params.id); need(run && run.status === 'finalized', 'Only a finalised run can be reopened');
    need(!S.list('payroll_runs', { status: 'finalized' }).some((r) => r.month > run.month), 'Reopen later months first');
    for (const p of S.list('payslips', { run_id: run.id })) S.update('payslips', p.id, { status: 'draft' }); S.update('payroll_runs', run.id, { status: 'draft', finalized_at: null });
    audit(ctx, 'reopen', 'payroll_runs', run.id, run.month); return S.get('payroll_runs', run.id);
  });
  route('DELETE', '/payroll/runs/:id', (ctx, { params }) => { requireHR(ctx); const run = S.get('payroll_runs', params.id); need(run && run.status === 'draft', 'Only a draft run can be deleted'); S.removeWhere('payslips', { run_id: run.id }); S.remove('payroll_runs', run.id); audit(ctx, 'delete', 'payroll_runs', run.id, run.month); return { ok: true }; });
  const csv = (rows) => rows.map((r) => r.map((c) => { const s = String(c ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n') + '\n';
  const csvFile = (name, rows) => file(name, 'text/csv', new TextEncoder().encode(csv(rows)));
  route('GET', '/payroll/runs/:id/bank.csv', (ctx, { params }) => {
    requireHR(ctx); const run = S.get('payroll_runs', params.id); if (!run) throw notFound();
    const rows = [['Employee code', 'Name', 'Account name', 'Account number', 'IFSC', 'Bank', 'Amount', 'Narration']];
    for (const p of S.list('payslips', { run_id: run.id })) { const e = getEmp(p.employee_id); const b = e.bank || {}; rows.push([e.emp_code, fullName(e), b.account_name || fullName(e), b.account_no || '', b.ifsc || '', b.bank_name || '', p.net_pay, `Salary ${run.month}`]); }
    return csvFile(`bank-transfer-${run.month}.csv`, rows);
  });
  route('GET', '/payroll/runs/:id/register.csv', (ctx, { params }) => {
    requireHR(ctx); const run = S.get('payroll_runs', params.id); if (!run) throw notFound();
    const slips = S.list('payslips', { run_id: run.id }); const eCodes = [...new Set(slips.flatMap((p) => p.earnings.map((e) => e.label)))]; const dCodes = [...new Set(slips.flatMap((p) => p.deductions.map((d) => d.label)))];
    const rows = [['Employee code', 'Name', 'Paid days', 'LOP days', ...eCodes, 'Gross', ...dCodes, 'Total deductions', 'Net pay', 'Employer PF', 'Employer ESI']];
    for (const p of slips) { const e = getEmp(p.employee_id); rows.push([e.emp_code, fullName(e), p.paid_days, p.lop_days, ...eCodes.map((c) => p.earnings.filter((x) => x.label === c).reduce((t, x) => t + x.amount, 0)), p.gross, ...dCodes.map((c) => p.deductions.filter((x) => x.label === c).reduce((t, x) => t + x.amount, 0)), p.total_deductions, p.net_pay, p.employer?.pf || 0, p.employer?.esi || 0]); }
    return csvFile(`payroll-register-${run.month}.csv`, rows);
  });
  route('GET', '/payslips', (ctx, { query }) => {
    const id = myEmpId(ctx, query); const self = ctx.emp && ctx.emp.id === id; if (!self) requireHR(ctx);
    return S.list('payslips', { employee_id: id, status: 'final' }, { orderBy: 'month', desc: true }).map(({ snapshot, ...p }) => p);
  });
  const slipAccess = (ctx, id) => { const p = S.get('payslips', id); if (!p) throw notFound(); if (!isHR(ctx) && !(ctx.emp && ctx.emp.id === p.employee_id && p.status === 'final')) throw forbidden(); return p; };
  route('GET', '/payslips/:id', (ctx, { params }) => { const p = slipAccess(ctx, params.id); return { payslip: p, doc: payslipDoc({ slip: p, employee: expand(getEmp(p.employee_id)), company: company() }) }; });
  route('GET', '/payslips/:id/pdf', (ctx, { params }) => { const p = slipAccess(ctx, params.id); const e = expand(getEmp(p.employee_id)); return file(`payslip-${e.emp_code}-${p.month}.pdf`, 'application/pdf', new Uint8Array(renderPdf(payslipDoc({ slip: p, employee: e, company: company() })))); });

  // Letters
  route('GET', '/letter-templates', (ctx) => { requireHR(ctx); syncTemplates(); return S.list('letter_templates'); });
  route('PUT', '/letter-templates/:id', (ctx, { params, body }) => { requireHR(ctx); const t = S.update('letter_templates', params.id, pick(body, ['name', 'title', 'body', 'active'])); audit(ctx, 'update', 'letter_templates', params.id); return t; });
  route('POST', '/letter-templates/:id/reset', (ctx, { params }) => { requireHR(ctx); const t = S.get('letter_templates', params.id); const d = DEFAULT_TEMPLATES.find((x) => x.type === t.type); return S.update('letter_templates', t.id, { title: d.title, body: d.body, name: d.name }); });
  route('POST', '/letters', (ctx, { body }) => { requireHR(ctx); need(body.employee_id || body.candidate_id, 'Choose an employee'); return issueLetter(ctx, body); });
  route('POST', '/letters/preview', (ctx, { body }) => {
    requireHR(ctx); const tpl = body.template || S.find('letter_templates', { type: body.type }) || DEFAULT_TEMPLATES.find((t) => t.type === body.type);
    const emp = body.employee_id ? expand(getEmp(body.employee_id)) : expand(S.list('employees').find((e) => e.status !== 'exited'));
    const extra = REVISION_LETTERS[body.type] && emp ? { ...revisionExtra(emp.id), ...(body.extra || {}) } : (body.extra || {});
    return renderLetterDoc({ template: tpl, company: company(), employee: emp || {}, extra, payrollSettings: pset(), policy: policy(), refNo: 'PREVIEW', date: today() });
  });
  route('GET', '/letters', (ctx, { query }) => {
    let rows = S.list('letters', {}, { orderBy: 'created_at', desc: true }); const L = lookups();
    if (query.employee_id) { requireSee(ctx, query.employee_id); if (!isHR(ctx) && !(ctx.emp && ctx.emp.id === query.employee_id)) throw forbidden(); rows = rows.filter((l) => l.employee_id === query.employee_id); }
    else if (query.scope === 'all') requireHR(ctx); else rows = rows.filter((l) => ctx.emp && l.employee_id === ctx.emp.id);
    return rows.map(({ doc, ...l }) => ({ ...l, employee_name: l.employee_id ? L.emp[l.employee_id] : (l.candidate_id ? S.get('candidates', l.candidate_id)?.name : '') }));
  });
  const letterAccess = (ctx, id) => { const l = S.get('letters', id); if (!l) throw notFound(); if (!isHR(ctx) && !(ctx.emp && ctx.emp.id === l.employee_id)) throw forbidden(); return l; };
  route('GET', '/letters/:id', (ctx, { params }) => letterAccess(ctx, params.id));
  route('GET', '/letters/:id/pdf', (ctx, { params }) => { const l = letterAccess(ctx, params.id); return file(`${l.type}-${l.ref_no.replace(/\//g, '-')}.pdf`, 'application/pdf', new Uint8Array(renderPdf(l.doc))); });
  route('DELETE', '/letters/:id', (ctx, { params }) => { requireHR(ctx); S.remove('letters', params.id); audit(ctx, 'delete', 'letters', params.id); return { ok: true }; });
  route('POST', '/letters/request', (ctx, { body }) => { need(ctx.emp, 'No employee profile linked to this login'); need(LETTER_TYPES[body.type], 'Choose a letter'); notify(hrUserIds(), 'Letter request', `${fullName(ctx.emp)} asked for a ${LETTER_TYPES[body.type].toLowerCase()}${body.purpose ? ' for ' + body.purpose : ''}.`, 'letters'); return { ok: true }; });

  // Exit
  const exitView = (x, L = lookups()) => ({ ...x, employee: brief(getEmp(x.employee_id), L) });
  route('GET', '/exits', (ctx, { query }) => {
    let rows = S.list('exits', {}, { orderBy: 'created_at', desc: true });
    if (query.scope === 'mine' || !isHR(ctx)) rows = rows.filter((x) => (ctx.emp && x.employee_id === ctx.emp.id) || canApprove(ctx, x.employee_id));
    return rows.map((x) => exitView(x));
  });
  route('GET', '/exits/:id', (ctx, { params }) => { const x = S.get('exits', params.id); if (!x) throw notFound(); requireSee(ctx, x.employee_id); return exitView(x); });
  route('POST', '/exits', (ctx, { body }) => {
    const empId = body.employee_id && isHR(ctx) ? body.employee_id : ctx.emp?.id; need(empId, 'No employee profile linked to this login'); const e = getEmp(empId);
    need(!S.list('exits', { employee_id: empId }).some((x) => !['withdrawn', 'rejected'].includes(x.status)), 'An exit is already in progress');
    const rd = body.resignation_date || today(); const nd = e.notice_days || policy().notice_days; const lwd = body.last_working_day || addDays(rd, nd);
    const byCompany = isHR(ctx) && body.employee_id && body.employee_id !== ctx.emp?.id;
    const x = S.insert('exits', { employee_id: empId, initiated_by: byCompany ? 'company' : 'employee', reason: body.reason || '', reason_detail: body.reason_detail || '', resignation_date: rd, notice_days: nd, last_working_day: lwd, status: byCompany ? 'approved' : 'submitted', notice_waived: false, checklist: EXIT_CHECKLIST.map(([title, owner]) => ({ title, owner, done: false })), interview: null, fnf: null, approved_by: byCompany ? ctx.user.id : null });
    if (byCompany) S.update('employees', empId, { status: 'notice' }); else notify(approverUsers(empId).concat(hrUserIds()), 'Resignation submitted', `${fullName(e)} has resigned. Requested last day ${lwd}.`, 'approvals');
    audit(ctx, 'exit_start', 'exits', x.id, fullName(e)); return exitView(x);
  });
  const exitDecision = (ctx, x, body) => {
    need(x.status === 'submitted', 'This resignation has already been decided'); if (!canApprove(ctx, x.employee_id)) throw forbidden();
    if (!body.approve) { const u = S.update('exits', x.id, { status: 'rejected', manager_comment: body.comment || '' }); const o = userOfEmp(x.employee_id); if (o) notify([o.id], 'Resignation not accepted', body.comment || 'Please talk to your manager.', 'exit'); return u; }
    const lwd = body.last_working_day || x.last_working_day;
    const u = S.update('exits', x.id, { status: 'approved', last_working_day: lwd, notice_waived: !!body.notice_waived, manager_comment: body.comment || '', approved_by: ctx.user.id });
    S.update('employees', x.employee_id, { status: 'notice' }); const o = userOfEmp(x.employee_id); if (o) notify([o.id], 'Resignation accepted', `Your last working day is ${lwd}.`, 'exit');
    audit(ctx, 'exit_approve', 'exits', x.id); return u;
  };
  route('POST', '/exits/:id/decision', (ctx, { params, body }) => { const x = S.get('exits', params.id); if (!x) throw notFound(); return exitView(exitDecision(ctx, x, body)); });
  route('PUT', '/exits/:id', (ctx, { params, body }) => {
    requireHR(ctx); const x = S.get('exits', params.id); if (!x) throw notFound();
    const patch = pick(body, ['last_working_day', 'notice_waived', 'reason', 'reason_detail', 'checklist', 'interview']);
    const u = S.update('exits', x.id, { ...patch, status: x.status === 'approved' && (patch.checklist || patch.interview) ? 'clearance' : x.status }); return exitView(u);
  });
  route('POST', '/exits/:id/interview', (ctx, { params, body }) => { const x = S.get('exits', params.id); if (!x) throw notFound(); need(isHR(ctx) || (ctx.emp && ctx.emp.id === x.employee_id), 'Not allowed'); return exitView(S.update('exits', x.id, { interview: { ...(body.answers || {}), submitted_at: nowIso() } })); });
  function fnfInput(x, extra) {
    const e = getEmp(x.employee_id); const lwd = x.last_working_day; const m = lwd.slice(0, 7);
    const runFinal = S.list('payroll_runs', { month: m, status: 'finalized' }).length > 0 && S.find('payslips', { employee_id: e.id, month: m });
    let paidDays = 0;
    if (!runFinal) { const days = monthDays(e.id, m).filter((d) => d.date <= lwd); paidDays = round2(days.filter((d) => d.status !== 'na').length - days.reduce((t, d) => t + d.lop, 0)); }
    const bal = balances(e.id, lwd.slice(0, 4), lwd).filter((b) => !b.unlimited).map((b) => ({ ...b, available: Math.max(0, b.available - b.pending) }));
    return { employee: e, exit: x, lastWorkingDay: lwd, leaveBalances: bal, lastMonthPaidDays: paidDays, daysInLastMonth: daysInMonth(m), extra };
  }
  route('POST', '/exits/:id/fnf', (ctx, { params, body }) => {
    requireHR(ctx); const x = S.get('exits', params.id); if (!x) throw notFound(); need(['approved', 'clearance', 'settled'].includes(x.status), 'Approve the resignation first');
    const extra = (body.extra || []).filter((l) => l.label && Number(l.amount) > 0).map((l) => ({ label: String(l.label).slice(0, 80), type: l.type === 'deduction' ? 'deduction' : 'earning', amount: Number(l.amount) }));
    const f = computeFnf(fnfInput(x, extra), pset()); f.extra = extra;
    return exitView(S.update('exits', x.id, { fnf: f, status: x.status === 'settled' ? 'settled' : 'clearance' }));
  });
  route('GET', '/exits/:id/fnf.pdf', (ctx, { params }) => { const x = S.get('exits', params.id); if (!x) throw notFound(); need(isHR(ctx) || (ctx.emp && ctx.emp.id === x.employee_id), 'Not allowed'); need(x.fnf, 'Compute the settlement first'); const e = expand(getEmp(x.employee_id)); return file(`fnf-${e.emp_code}.pdf`, 'application/pdf', new Uint8Array(renderPdf(fnfDoc({ exit: x, employee: e, company: company() })))); });
  route('POST', '/exits/:id/complete', (ctx, { params, body }) => {
    requireHR(ctx); const x = S.get('exits', params.id); if (!x) throw notFound(); need(x.fnf, 'Compute the full and final settlement first'); need(x.status !== 'settled', 'Already completed');
    const open = (x.checklist || []).filter((c) => !c.done); need(!open.length || body.force, `${open.length} clearance items are still open`);
    S.update('exits', x.id, { status: 'settled' }); S.update('employees', x.employee_id, { status: 'exited', exit_date: x.last_working_day });
    const u = userOfEmp(x.employee_id); if (u && x.last_working_day <= today()) { S.update('users', u.id, { active: false }); S.removeWhere('sessions', { user_id: u.id }); }
    const letters = []; if (body.issue_letters !== false) { letters.push(issueLetter(ctx, { type: 'relieving', employee_id: x.employee_id })); letters.push(issueLetter(ctx, { type: 'experience', employee_id: x.employee_id })); }
    for (const a of S.list('assets', { employee_id: x.employee_id }).filter((a) => !a.returned_on)) S.update('assets', a.id, { returned_on: today() });
    audit(ctx, 'exit_complete', 'exits', x.id); return { exit: exitView(S.get('exits', x.id)), letters };
  });
  route('POST', '/exits/:id/withdraw', (ctx, { params }) => {
    const x = S.get('exits', params.id); if (!x) throw notFound(); const own = ctx.emp && ctx.emp.id === x.employee_id;
    need((own && x.status === 'submitted') || (isHR(ctx) && x.status !== 'settled'), 'This exit can no longer be withdrawn');
    S.update('exits', x.id, { status: 'withdrawn' }); const e = getEmp(x.employee_id); if (e.status === 'notice') S.update('employees', e.id, { status: e.confirmation_date || !e.probation_end ? 'active' : 'probation' });
    audit(ctx, 'exit_withdraw', 'exits', x.id); return { ok: true };
  });

  // Notifications
  route('GET', '/notifications', (ctx) => S.list('notifications', { user_id: ctx.user.id }, { orderBy: 'created_at', desc: true, limit: 50 }));
  route('POST', '/notifications/read', (ctx) => { for (const n of S.list('notifications', { user_id: ctx.user.id, read: false })) S.update('notifications', n.id, { read: true }); return { ok: true }; });

  // Settings
  route('GET', '/settings', (ctx) => { requireHR(ctx); const c = company(); return { company: c, policy: policy(), payroll: pset() }; });
  route('PUT', '/settings/company', (ctx, { body }) => { requireAdmin(ctx); const u = S.update('company', 'company', pick(body, ['name', 'legal_name', 'address', 'city', 'state', 'pincode', 'phone', 'email', 'website', 'pan', 'tan', 'gstin', 'timezone', 'signatory_name', 'signatory_title'])); audit(ctx, 'update', 'company', 'company'); return u; });
  route('PUT', '/settings/policy', (ctx, { body }) => { requireAdmin(ctx); S.update('company', 'company', { policy: { ...policy(), ...body } }); audit(ctx, 'update', 'policy', 'company'); return policy(); });
  route('PUT', '/settings/payroll', (ctx, { body }) => { requireAdmin(ctx); S.update('company', 'company', { payroll: body }); audit(ctx, 'update', 'payroll_settings', 'company'); return pset(); });
  for (const [kind, fields] of Object.entries(SETTINGS_KINDS)) {
    route('GET', `/settings/${kind}`, () => S.list(kind));
    route('POST', `/settings/${kind}`, (ctx, { body }) => { requireHR(ctx); need(body.name, 'Name is needed'); return S.insert(kind, { ...(kind === 'leave_types' ? { active: true, accrual: 'annual', paid: true } : {}), ...pick(body, fields) }); });
    route('PUT', `/settings/${kind}/:id`, (ctx, { params, body }) => { requireHR(ctx); return S.update(kind, params.id, pick(body, fields)); });
    route('DELETE', `/settings/${kind}/:id`, (ctx, { params }) => {
      requireHR(ctx);
      const col = { departments: 'department_id', designations: 'designation_id', locations: 'location_id' }[kind];
      if (col) need(!S.list('employees').some((e) => e[col] === params.id && e.status !== 'exited'), 'Employees still use this. Move them first.');
      if (kind === 'leave_types') { S.update(kind, params.id, { active: false }); return { ok: true }; }
      S.remove(kind, params.id); return { ok: true };
    });
  }
  route('GET', '/people/roles', (ctx) => {
    requireHR(ctx); const L = lookups(); const users = S.list('users'); const emps = S.list('employees').filter((e) => e.status !== 'exited');
    return emps.map((e) => { const u = users.find((x) => x.employee_id === e.id);
      return { id: e.id, emp_code: e.emp_code, full_name: fullName(e), email: e.email, designation_name: L.desig[e.designation_id] || '', department_name: L.dept[e.department_id] || '',
        manager_id: e.manager_id || null, manager_name: L.emp[e.manager_id] || '', user_id: u ? u.id : null, role: u ? u.role : null, login_active: u ? !!u.active : false,
        reportees: emps.filter((x) => x.manager_id === e.id).map((x) => ({ id: x.id, full_name: fullName(x) })) }; }).sort((a, b) => a.full_name.localeCompare(b.full_name));
  });
  route('POST', '/people/:id/reportees', (ctx, { params, body }) => {
    requireHR(ctx); const m = getEmp(params.id); need(m.status !== 'exited', 'This person has left');
    const want = new Set(body.employee_ids || []); need(!want.has(m.id), 'A person cannot report to themselves');
    for (const id of want) { getEmp(id); checkManager(id, m.id); }
    const current = S.list('employees', { manager_id: m.id }).filter((x) => x.status !== 'exited');
    S.tx(() => {
      for (const id of want) S.update('employees', id, { manager_id: m.id });
      for (const x of current) if (!want.has(x.id)) S.update('employees', x.id, { manager_id: body.reassign_to && body.reassign_to !== x.id ? body.reassign_to : (m.manager_id || null) });
    });
    const u = S.find('users', { employee_id: m.id });
    if (want.size && u && u.role === 'employee' && body.make_manager !== false) S.update('users', u.id, { role: 'manager' });
    audit(ctx, 'set_reportees', 'employees', m.id, `${want.size} reportees`);
    return { ok: true, reportees: want.size };
  });
  route('GET', '/users', (ctx) => { requireHR(ctx); const L = lookups(); return S.list('users').map(({ password_hash, ...u }) => ({ ...u, employee_name: L.emp[u.employee_id] || '' })); });
  route('PUT', '/users/:id', (ctx, { params, body }) => {
    requireAdmin(ctx); const u = S.get('users', params.id); if (!u) throw notFound(); need(u.id !== ctx.user.id || body.active !== false, 'You cannot deactivate yourself');
    const patch = pick(body, ['role', 'active']); if (patch.role) need(['admin', 'hr', 'manager', 'employee'].includes(patch.role), 'Unknown role');
    if (patch.active === false) S.removeWhere('sessions', { user_id: u.id }); audit(ctx, 'update', 'users', u.id, JSON.stringify(patch)); const { password_hash, ...rest } = S.update('users', u.id, patch); return rest;
  });
  route('POST', '/users', async (ctx, { body }) => {
    requireAdmin(ctx); const email = String(body.email || '').toLowerCase(); need(email, 'Email is needed'); need(!S.find('users', { email }), 'This email already has a login');
    const pw = body.password || ('Tk' + uid().slice(0, 8) + '9'); const p = passwordProblem(pw); need(!p, p);
    const u = S.insert('users', { email, password_hash: await hashPassword(pw), role: body.role || 'hr', employee_id: body.employee_id || null, active: true }); audit(ctx, 'create', 'users', u.id, email);
    return { email, role: u.role, temporary_password: pw };
  });
  route('GET', '/audit', (ctx) => { requireAdmin(ctx); const users = Object.fromEntries(S.list('users').map((u) => [u.id, u.email])); return S.list('audit_log', {}, { orderBy: 'created_at', desc: true, limit: 300 }).map((a) => ({ ...a, user_email: users[a.user_id] || '' })); });

  // Reports
  route('GET', '/reports/attendance.csv', (ctx, { query }) => {
    requireHR(ctx); const month = query.month || today().slice(0, 7);
    const rows = [['Employee code', 'Name', 'Department', 'Days worked (WFH)', 'Half days', 'Leave days', 'Absent days', 'Holidays', 'Weekly offs', 'Loss of pay days']]; const L = lookups();
    for (const e of S.list('employees').filter((x) => x.date_of_joining <= monthEnd(month) && (!x.exit_date || x.exit_date >= monthStart(month)))) {
      const s = monthSummary(monthDays(e.id, month)); rows.push([e.emp_code, fullName(e), L.dept[e.department_id] || '', s.present + s.wfh, s.half_day, s.leave + s.half_leave * 0.5, s.absent, s.holiday, s.weekoff, s.lop]);
    }
    return csvFile(`attendance-${month}.csv`, rows);
  });
  route('GET', '/reports/employees.csv', (ctx) => {
    requireHR(ctx); const L = lookups();
    const rows = [['Employee code', 'First name', 'Last name', 'Work email', 'Phone', 'Department', 'Designation', 'Manager', 'Location', 'Employment type', 'Work mode', 'Status', 'Date of joining', 'Probation end', 'Exit date', 'Annual CTC']];
    for (const e of S.list('employees')) { const x = expand(e, L); rows.push([x.emp_code, x.first_name, x.last_name, x.email, x.phone, x.department_name, x.designation_name, x.manager_name, x.location_name, x.employment_type, x.work_mode, x.status, x.date_of_joining, x.probation_end, x.exit_date, x.ctc_annual]); }
    return csvFile('employees.csv', rows);
  });

  // ---------- dispatcher ----------
  async function authContext(token) {
    if (!token) return null; const s = S.find('sessions', { token_hash: await sha256(token) });
    if (!s || s.expires_at < nowIso()) return null; const u = S.get('users', s.user_id); if (!u || !u.active) return null;
    return { user: u, emp: u.employee_id ? S.get('employees', u.employee_id) : null, tokenHash: s.token_hash };
  }
  async function dispatch({ method = 'GET', path, body = {}, query = {}, token }) {
    try {
      const p = path.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
      const candidates = routes.filter((r) => r.re.test(p)); if (!candidates.length) throw notFound('No such endpoint');
      const r = candidates.find((x) => x.method === method); if (!r) throw new HttpError(405, 'Method not allowed');
      const m = p.match(r.re); const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      let ctx = null;
      if (r.auth) { ctx = await authContext(token); if (!ctx) throw new HttpError(401, 'Please sign in again'); }
      const out = await r.handler(ctx, { params, body: body || {}, query: query || {} });
      if (out && out.__file) return { status: 200, file: out };
      return { status: 200, body: out ?? { ok: true } };
    } catch (e) {
      if (e instanceof HttpError) return { status: e.status, body: { error: e.message } };
      (opts.log || console.error)(e);
      return { status: 500, body: { error: 'Something went wrong. Please try again.' } };
    }
  }
  return { dispatch, internals: { monthDays, balances, slipFor, computeRun, issueLetter, createEmployee, createLogin, today } };
}

function pick(o, keys) { const out = {}; for (const k of keys) if (o[k] !== undefined) out[k] = o[k]; return out; }

// Creates the company row, defaults and the first admin login on a new database.
export async function bootstrap(S, { companyName = 'My Company', adminEmail, adminPassword, city = '', state = '' } = {}) {
  if (S.get('company', 'company')) return false;
  S.insert('company', { id: 'company', name: companyName, legal_name: companyName, city, state, timezone: TZ_DEFAULT, signatory_name: 'HR Manager', signatory_title: 'Human Resources', policy: {}, payroll: {} });
  for (const lt of DEFAULT_LEAVE_TYPES) S.insert('leave_types', { ...lt, active: true });
  for (const t of DEFAULT_TEMPLATES) S.insert('letter_templates', { type: t.type, name: t.name, title: t.title, body: t.body, active: true });
  if (adminEmail) {
    const p = passwordProblem(adminPassword); if (p) throw new Error('Admin password: ' + p);
    S.insert('users', { email: adminEmail.toLowerCase(), password_hash: await hashPassword(adminPassword), role: 'admin', employee_id: null, active: true });
  }
  return true;
}
