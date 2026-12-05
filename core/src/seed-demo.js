// Demo data for previews and for trying the apps. Every person, number and document here is made up.
import { bootstrap, createApi } from './api.js';
import { hashPassword } from './auth.js';
import { addDays, addMonthsToDate, dateInTz, eachDay, weekday, seededRandom, addMonths, TZ_DEFAULT, localToIso } from './util.js';
import { computeFnf, payrollSettings } from './payroll.js';

export const DEMO_PASSWORD = 'Demo@1234';
export const DEMO_LOGINS = [
  { role: 'Admin', email: 'admin@sample.demo', who: 'Full access and settings' },
  { role: 'HR', email: 'hr@sample.demo', who: 'Meera Iyer, HR Manager' },
  { role: 'Manager', email: 'manager@sample.demo', who: 'Rahul Menon, Engineering Manager' },
  { role: 'Employee', email: 'employee@sample.demo', who: 'Priya Nair, Software Engineer' },
];

export async function seedDemo(S, { today } = {}) {
  const t = today || dateInTz(new Date(), TZ_DEFAULT);
  await bootstrap(S, { companyName: 'Sample Company Pvt Ltd', city: 'Bengaluru', state: 'Karnataka' });
  S.update('company', 'company', { legal_name: 'Sample Company Pvt Ltd', address: 'Sample address (update in Settings)', pincode: '560001', email: 'hr@sample.demo', website: 'example.com', signatory_name: 'Meera Iyer', signatory_title: 'HR Manager' });
  S.update('company', 'company', { policy: { ...(S.get('company', 'company').policy || {}), work_mode: 'office_and_wfh', allow_field: true } }); // the demo company works from office, from home or in the field
  const rnd = seededRandom(20261128);
  const pickR = (arr) => arr[Math.floor(rnd() * arr.length)];
  const dept = Object.fromEntries(['Engineering', 'Cloud Operations', 'Sales', 'Finance', 'HR and Admin'].map((n) => [n, S.insert('departments', { name: n }).id]));
  const des = Object.fromEntries([['Engineering Manager', 3], ['HR Manager', 3], ['Software Engineer', 1], ['Senior Cloud Engineer', 2], ['Cloud Operations Lead', 3], ['Voice AI Engineer', 1], ['Sales Manager', 3], ['Business Development Executive', 1], ['Accounts Executive', 1], ['Support Engineer', 1], ['UI Designer', 1], ['Cloud Engineer', 1], ['Senior Sales Executive', 2], ['Admin Executive', 1], ['DevOps Intern', 0], ['Backend Engineer', 1], ['QA Engineer', 1], ['Senior Voice AI Engineer', 2]].map(([n, l]) => [n, S.insert('designations', { name: n, level: l }).id]));
  const office = S.insert('locations', { name: 'Bengaluru', address: 'Sample address, set yours in Settings' });

  const people = [
    ['Rahul', 'Menon', 'Engineering Manager', 'Engineering', '2019-07-01', 2800000, null, 'male', 'remote', '1986-11-04'],
    ['Meera', 'Iyer', 'HR Manager', 'HR and Admin', '2020-03-16', 1500000, null, 'female', 'remote', '1988-02-21'],
    ['Priya', 'Nair', 'Software Engineer', 'Engineering', '2023-06-05', 1000000, 'Rahul', 'female', 'remote', '1997-12-09'],
    ['Karthik', 'Gowda', 'Senior Cloud Engineer', 'Cloud Operations', '2021-09-01', 1600000, 'Anand', 'male', 'remote', '1992-05-30'],
    ['Anand', 'Krishnan', 'Cloud Operations Lead', 'Cloud Operations', '2018-11-12', 2200000, null, 'male', 'remote', '1985-08-17'],
    ['Sneha', 'Kulkarni', 'Voice AI Engineer', 'Engineering', '2024-01-08', 900000, 'Rahul', 'female', 'remote', '1998-11-23'],
    ['Farhan', 'Sheikh', 'Sales Manager', 'Sales', '2022-04-18', 1400000, null, 'male', 'remote', '1990-01-12'],
    ['Divya', 'Reddy', 'Business Development Executive', 'Sales', addDays(t, -300), 480000, 'Farhan', 'female', 'remote', '2000-06-02'],
    ['Vikram', 'Shetty', 'Accounts Executive', 'Finance', '2023-10-09', 540000, 'Meera', 'male', 'remote', '1995-11-28'],
    ['Ananya', 'Bhat', 'Support Engineer', 'Cloud Operations', '2024-07-15', 300000, 'Anand', 'female', 'remote', '2001-03-14'],
    ['Rohan', 'Das', 'Software Engineer', 'Engineering', addDays(addMonthsToDate(t, -6), 4), 840000, 'Rahul', 'male', 'remote', '1999-09-19'],
    ['Kavya', 'Pillai', 'UI Designer', 'Engineering', addDays(t, -12), 720000, 'Rahul', 'female', 'remote', '1999-04-07'],
    ['Nikhil', 'Joshi', 'Cloud Engineer', 'Cloud Operations', '2022-01-10', 1100000, 'Anand', 'male', 'remote', '1994-07-25'],
    ['Suresh', 'Babu', 'Senior Sales Executive', 'Sales', '2020-06-01', 900000, 'Farhan', 'male', 'remote', '1989-10-03'],
    ['Lakshmi', 'Narayan', 'Admin Executive', 'HR and Admin', '2021-02-01', 420000, 'Meera', 'female', 'remote', '1991-12-15'],
    ['Aditya', 'Kumar', 'DevOps Intern', 'Cloud Operations', addMonthsToDate(t, -5), 240000, 'Karthik', 'male', 'remote', '2003-02-11'],
  ];
  const E = {}; let code = 1000;
  for (const [first, last, d, dp, doj, ctc, , gender, mode, dob] of people) {
    code++;
    const intern = d === 'DevOps Intern';
    const probEnd = intern ? null : addDays(addMonthsToDate(doj, 6), -1);
    const status = probEnd && probEnd >= t ? 'probation' : 'active';
    E[first] = S.insert('employees', {
      emp_code: 'EMP' + code, first_name: first, last_name: last, email: `${first}.${last}@sample.demo`.toLowerCase(), personal_email: `${first}${code}@example.com`.toLowerCase(), phone: '9' + String(Math.floor(rnd() * 1e9)).padStart(9, '0'),
      dob, gender, marital_status: rnd() > 0.5 ? 'married' : 'single', blood_group: pickR(['A+', 'B+', 'O+', 'AB+', 'O-']), address: `${Math.floor(rnd() * 300) + 1}, ${pickR(['Indiranagar', 'Koramangala', 'HSR Layout', 'Jayanagar', 'Whitefield', 'Malleshwaram'])}, Bengaluru 5600${Math.floor(rnd() * 90 + 10)}`,
      emergency_contact: { name: 'Family contact', relation: 'Parent', phone: '9' + String(Math.floor(rnd() * 1e9)).padStart(9, '0') },
      department_id: dept[dp], designation_id: des[d], location_id: office.id, manager_id: null, employment_type: intern ? 'intern' : 'full_time', work_mode: mode,
      date_of_joining: doj, probation_end: probEnd, confirmation_date: status === 'active' && probEnd ? addDays(probEnd, 1) : null, status, notice_days: 30,
      pan: `DEMO${String.fromCharCode(65 + Math.floor(rnd() * 26))}${String(Math.floor(rnd() * 9000) + 1000)}${String.fromCharCode(65 + Math.floor(rnd() * 26))}`, aadhaar_last4: String(Math.floor(rnd() * 9000) + 1000), uan: '9999' + String(Math.floor(rnd() * 1e8)).padStart(8, '0'),
      bank: { account_name: `${first} ${last}`, account_no: '5010' + String(Math.floor(rnd() * 1e8)).padStart(8, '0'), ifsc: 'DEMO0001234', bank_name: 'Demo Bank' }, ctc_annual: ctc, tax_regime: first === 'Anand' ? 'old' : 'new', tax_declarations: first === 'Anand' ? { sec80c: 150000, sec80d: 25000 } : {},
    });
    S.insert('salary_revisions', { employee_id: E[first].id, effective_from: doj, ctc_annual: ctc, reason: 'Joining', by_user: null });
    S.insert('assets', { employee_id: E[first].id, name: 'Laptop', tag: 'AST-LAP-' + code, issued_on: doj, returned_on: null });
  }
  for (const [first, , , , , , mgr] of people) if (mgr) S.update('employees', E[first].id, { manager_id: E[mgr].id });
  S.update('departments', dept.Engineering, { head_id: E.Rahul.id }); S.update('departments', dept['Cloud Operations'], { head_id: E.Anand.id }); S.update('departments', dept.Sales, { head_id: E.Farhan.id }); S.update('departments', dept['HR and Admin'], { head_id: E.Meera.id });
  S.update('employees', E.Kavya.id, { status: 'probation' });
  // Exited employee: about two months ago
  const suresExit = addDays(addMonths(t.slice(0, 7), -1) + '-01', -1);
  S.update('employees', E.Suresh.id, { status: 'exited', exit_date: suresExit });
  // Employee serving notice
  const nikResign = addDays(t, -18);
  S.update('employees', E.Nikhil.id, { status: 'notice' });

  // Logins
  const hash = await hashPassword(DEMO_PASSWORD, 60000);
  const users = {};
  users.admin = S.insert('users', { email: 'admin@sample.demo', password_hash: hash, role: 'admin', employee_id: null, active: true });
  users.hr = S.insert('users', { email: 'hr@sample.demo', password_hash: hash, role: 'hr', employee_id: E.Meera.id, active: true });
  users.mgr = S.insert('users', { email: 'manager@sample.demo', password_hash: hash, role: 'manager', employee_id: E.Rahul.id, active: true });
  users.emp = S.insert('users', { email: 'employee@sample.demo', password_hash: hash, role: 'employee', employee_id: E.Priya.id, active: true });
  for (const n of ['Karthik', 'Anand', 'Sneha', 'Farhan', 'Divya', 'Vikram', 'Ananya', 'Rohan', 'Kavya', 'Nikhil', 'Lakshmi', 'Aditya']) S.insert('users', { email: E[n].email, password_hash: hash, role: ['Anand', 'Farhan'].includes(n) ? 'manager' : 'employee', employee_id: E[n].id, active: true });
  S.insert('users', { email: E.Suresh.email, password_hash: hash, role: 'employee', employee_id: E.Suresh.id, active: false });

  // Sample holiday list (confirm the dates for your state before use)
  for (const [d, n] of [['2026-01-01', "New Year's Day"], ['2026-01-15', 'Makara Sankranti'], ['2026-01-26', 'Republic Day'], ['2026-03-19', 'Ugadi'], ['2026-04-03', 'Good Friday'], ['2026-05-01', 'May Day'], ['2026-08-15', 'Independence Day'], ['2026-09-14', 'Ganesha Chaturthi'], ['2026-10-02', 'Gandhi Jayanti'], ['2026-10-20', 'Vijayadashami'], ['2026-11-01', 'Kannada Rajyotsava'], ['2026-11-09', 'Deepavali'], ['2026-12-25', 'Christmas'], ['2027-01-01', "New Year's Day"], ['2027-01-15', 'Makara Sankranti'], ['2027-01-26', 'Republic Day']]) S.insert('holidays', { date: d, name: n, optional: false });

  const api = createApi(S, { today: () => t, log: () => {} });
  const lt = Object.fromEntries(S.list('leave_types').map((x) => [x.code, x.id]));
  const holidays = new Set(S.list('holidays').map((h) => h.date));
  const working = (d) => [1, 2, 3, 4, 5].includes(weekday(d)) && !holidays.has(d);

  // Past leave (approved), chosen so balances stay positive
  const leaves = [['Karthik', 'EL', -40, 3], ['Anand', 'CL', -25, 1], ['Sneha', 'SL', -33, 1], ['Farhan', 'CL', -12, 2], ['Divya', 'SL', -47, 1], ['Vikram', 'CL', -19, 1], ['Rahul', 'EL', -55, 2], ['Meera', 'CL', -8, 1], ['Priya', 'SL', -29, 1], ['Priya', 'CL', -61, 1], ['Lakshmi', 'EL', -36, 2], ['Rohan', 'CL', -15, 1], ['Nikhil', 'SL', -22, 1], ['Ananya', 'LOP', -44, 1]];
  const onLeave = {};
  for (const [n, c, off, len] of leaves) {
    let from = addDays(t, off); while (!working(from)) from = addDays(from, 1);
    let to = from, days = 1; while (days < len) { to = addDays(to, 1); if (working(to)) days++; }
    S.insert('leave_requests', { employee_id: E[n].id, leave_type_id: lt[c], from_date: from, to_date: to, half_day: 'none', days: len, reason: c === 'SL' ? 'Not feeling well' : 'Personal work', status: 'approved', approver_id: users.hr.id, decided_at: new Date().toISOString(), comment: '' });
    for (const d of eachDay(from, to)) (onLeave[n] ||= new Set()).add(d);
  }
  // Attendance for the last 75 days
  const start = addDays(t, -75);
  const nowHour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ_DEFAULT, hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  for (const n of Object.keys(E)) {
    const e = S.get('employees', E[n].id);
    for (const d of eachDay(start, t)) {
      if (d < e.date_of_joining || (e.exit_date && d > e.exit_date) || !working(d) || onLeave[n]?.has(d)) continue;
      if (d === t && (['Priya', 'Rahul', 'Meera'].includes(n) || nowHour < 10)) continue;
      if (d !== t && rnd() < 0.012 && !['Priya'].includes(n)) continue; // occasional absence
      const mode = (() => { const x = rnd(); return x < 0.45 ? 'office' : x < 0.88 ? 'wfh' : 'field'; })(); // a mix of the three ways to check in
      const inMin = 9 * 60 + 5 + Math.floor(rnd() * 55); const half = rnd() < 0.02; const dur = half ? 270 : 500 + Math.floor(rnd() * 70);
      const hh = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      const ci = localToIso(d, hh(inMin)); const co = d === t ? null : localToIso(d, hh(Math.min(inMin + dur, 23 * 60)));
      const lat = 12.9 + rnd() * 0.15, lng = 77.5 + rnd() * 0.2;
      S.insert('attendance', { employee_id: e.id, date: d, check_in: ci, check_out: co, mode, in_lat: +lat.toFixed(5), in_lng: +lng.toFixed(5), in_accuracy: 20, in_distance_m: null, out_lat: null, out_lng: null, worked_minutes: co ? Math.round((new Date(co) - new Date(ci)) / 60000) : null, source: rnd() < 0.7 ? 'app' : 'web', note: '', flags: inMin > 9 * 60 + 45 ? { late_minutes: inMin - (9 * 60 + 45) } : {} });
    }
  }
  // Pending requests for the approvals inbox
  const nextWorking = (n) => { let d = addDays(t, n); while (!working(d)) d = addDays(d, 1); return d; };
  S.insert('leave_requests', { employee_id: E.Sneha.id, leave_type_id: lt.SL, from_date: nextWorking(1), to_date: nextWorking(1), half_day: 'none', days: 1, reason: 'Doctor appointment', status: 'pending' });
  S.insert('leave_requests', { employee_id: E.Priya.id, leave_type_id: lt.CL, from_date: nextWorking(8), to_date: nextWorking(8), half_day: 'none', days: 1, reason: 'Family function', status: 'pending' });
  S.insert('leave_requests', { employee_id: E.Karthik.id, leave_type_id: lt.EL, from_date: nextWorking(12), to_date: nextWorking(14), half_day: 'none', days: 3, reason: 'Trip home', status: 'pending' });
  S.insert('leave_requests', { employee_id: E.Lakshmi.id, leave_type_id: lt.CL, from_date: nextWorking(3), to_date: nextWorking(3), half_day: 'first', days: 0.5, reason: 'Bank work', status: 'pending' });
  S.insert('regularizations', { employee_id: E.Sneha.id, date: addDays(t, -6), check_in: '09:40', check_out: '18:45', mode: 'wfh', reason: 'Forgot to check out', status: 'pending' });

  // Onboarding progress for the new joiner, other checklists complete
  const { ONBOARDING_CHECKLIST } = await import('./defaults.js');
  for (const n of Object.keys(E)) ONBOARDING_CHECKLIST.forEach(([title, owner], i) => S.insert('onboarding_tasks', { employee_id: E[n].id, title, category: owner, owner, due_date: addDays(E[n].date_of_joining, 7), done: n !== 'Kavya' || i < 5, done_at: new Date().toISOString(), sort: i }));
  S.insert('documents', { employee_id: E.Priya.id, doc_type: 'pan', name: 'pan-card-sample.txt', mime: 'text/plain', size: 30, data: btoa('Sample document for the demo.'), verified: true, uploaded_by: users.emp.id });
  S.insert('documents', { employee_id: E.Kavya.id, doc_type: 'photo', name: 'photo-sample.txt', mime: 'text/plain', size: 30, data: btoa('Sample document for the demo.'), verified: false, uploaded_by: users.hr.id });

  // Candidates
  S.insert('candidates', { name: 'Ishaan Malhotra', email: 'ishaan.m@example.com', phone: '9800000001', designation_id: des['Backend Engineer'], department_id: dept.Engineering, location_id: office.id, manager_id: E.Rahul.id, offered_ctc: 1200000, expected_doj: nextWorking(16), status: 'offer_draft', notes: 'Strong on Node and Postgres', employment_type: 'full_time' });
  S.insert('candidates', { name: 'Neha Agarwal', email: 'neha.a@example.com', phone: '9800000002', designation_id: des['QA Engineer'], department_id: dept.Engineering, location_id: office.id, manager_id: E.Rahul.id, offered_ctc: 650000, expected_doj: nextWorking(25), status: 'accepted', notes: '', employment_type: 'full_time' });

  // Use the API for letters, exits and payroll so the demo matches real behaviour
  const sess = await api.dispatch({ method: 'POST', path: '/auth/login', body: { email: 'admin@sample.demo', password: DEMO_PASSWORD } });
  const token = sess.body.token; const call = async (method, path, body) => { const r = await api.dispatch({ method, path, body, token }); if (r.status !== 200) throw new Error(`${path}: ${r.body?.error}`); return r.body; };
  const c2 = S.list('candidates').find((c) => c.name === 'Neha Agarwal'); await call('POST', `/candidates/${c2.id}/offer`); await call('POST', `/candidates/${c2.id}/status`, { status: 'accepted' });
  await call('POST', '/letters', { type: 'offer', employee_id: E.Kavya.id }); await call('POST', '/letters', { type: 'appointment', employee_id: E.Kavya.id });
  // Salary revisions with their letters: a yearly increment with a custom package, an annual raise and a promotion
  const april = `${t >= t.slice(0, 4) + '-04-01' ? t.slice(0, 4) : Number(t.slice(0, 4)) - 1}-04-01`;
  await call('POST', `/employees/${E.Karthik.id}/salary`, { kind: 'increment', ctc_annual: 1760000, effective_from: april, salary_overrides: { basic_pct_of_ctc: 45, hra_pct_of_basic: 40, allowances: [{ label: 'Internet allowance', amount: 1500 }] } });
  await call('POST', `/employees/${E.Priya.id}/salary`, { kind: 'annual_raise', ctc_annual: 1100000, effective_from: april });
  await call('POST', `/employees/${E.Sneha.id}/salary`, { kind: 'promotion', ctc_annual: 1080000, designation_id: des['Senior Voice AI Engineer'], effective_from: april });
  await call('POST', '/letters', { type: 'confirmation', employee_id: E.Priya.id }); await call('POST', '/letters', { type: 'salary_certificate', employee_id: E.Priya.id, extra: { purpose: 'a home loan application' } });
  // Payroll: two finalised months before this one
  for (const m of [addMonths(t.slice(0, 7), -2), addMonths(t.slice(0, 7), -1)]) { const run = await call('POST', '/payroll/runs', { month: m }); await call('POST', `/payroll/runs/${run.id}/finalize`); }
  // Settled exit for Suresh
  const x1 = S.insert('exits', { employee_id: E.Suresh.id, initiated_by: 'employee', reason: 'Better opportunity', reason_detail: '', resignation_date: addDays(suresExit, -30), notice_days: 30, last_working_day: suresExit, status: 'approved', notice_waived: false, checklist: [['Knowledge transfer complete', 'manager'], ['Laptop and assets returned', 'it'], ['Email and system access revoked', 'it'], ['Pending expenses settled', 'finance'], ['Exit interview done', 'hr'], ['No dues from all teams', 'hr']].map(([title, owner]) => ({ title, owner, done: true })), interview: { rating: 4, liked: 'Supportive team', improve: 'Faster appraisals' }, fnf: null, approved_by: users.hr.id });
  await call('POST', `/exits/${x1.id}/fnf`, {}); await call('POST', `/exits/${x1.id}/complete`, {});
  // Nikhil serving notice
  S.insert('exits', { employee_id: E.Nikhil.id, initiated_by: 'employee', reason: 'Higher studies', reason_detail: 'Moving abroad for a masters programme', resignation_date: nikResign, notice_days: 30, last_working_day: addDays(nikResign, 30), status: 'clearance', notice_waived: false, checklist: [['Knowledge transfer complete', 'manager', true], ['Laptop and assets returned', 'it', false], ['Email and system access revoked', 'it', false], ['Pending expenses settled', 'finance', true], ['Exit interview done', 'hr', false], ['No dues from all teams', 'hr', false]].map(([title, owner, done]) => ({ title, owner, done })), interview: null, fnf: null, approved_by: users.mgr.id });
  await call('POST', '/auth/logout');
  S.removeWhere('notifications', {});
  S.insert('notifications', { user_id: users.emp.id, title: 'Welcome to the HRMS', body: 'Check in from the Attendance page or the mobile app.', view: 'attendance', read: false });
  return { today: t };
}
