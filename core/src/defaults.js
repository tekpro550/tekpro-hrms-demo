// Default company policy and statutory payroll settings.
// IMPORTANT: statutory rates and slabs below are starting points only. Have your accountant confirm them before a real payroll run.
export const DEFAULT_POLICY = {
  work_week: [1, 2, 3, 4, 5],          // 0 Sunday ... 6 Saturday
  shift_start: '09:30', shift_end: '18:30', grace_minutes: 15,
  full_day_minutes: 480, half_day_minutes: 240,
  work_mode: 'wfh_only',                // 'wfh_only': every check in is work from home; 'office_and_wfh': the person picks Office, Work from home or Field when checking in
  allow_field: true,                    // with office_and_wfh: allow field work as a third choice
  require_location: true,               // capture GPS on check in from the mobile app (every check in is work from home)
  notice_days: 30, probation_months: 6,
  absent_as_lop: true,                  // a working day with no attendance and no leave counts as loss of pay
  leave_approver: 'manager',            // 'manager' or 'hr'
};

export const DEFAULT_PAYROLL = {
  basic_pct_of_ctc: 50,                 // Basic as % of monthly CTC
  hra_pct_of_basic: 40,                 // 50 for metro cities
  ctc_includes_employer_pf: true,
  ctc_includes_gratuity: false,
  pf: { enabled: true, employee_rate: 12, employer_rate: 12, wage_ceiling: 15000, restrict_to_ceiling: true },
  esi: { enabled: true, employee_rate: 0.75, employer_rate: 3.25, wage_ceiling: 21000 },
  pt: { enabled: true, state: 'Karnataka', slabs: [{ min: 0, amount: 0 }, { min: 25000, amount: 200 }], february_amount: 300 },
  tds: {
    enabled: true, default_regime: 'new', cess_pct: 4,
    new: { standard_deduction: 75000, rebate_limit: 1200000, rebate_max: 60000, slabs: [[400000, 0], [800000, 5], [1200000, 10], [1600000, 15], [2000000, 20], [2400000, 25], [null, 30]] },
    old: { standard_deduction: 50000, rebate_limit: 500000, rebate_max: 12500, chapter_via_cap: 150000, slabs: [[250000, 0], [500000, 5], [1000000, 20], [null, 30]] },
  },
  gratuity: { min_years: 5, days_per_year: 15, divisor: 26, cap: 2000000 },
  leave_encash_divisor: 30,
  lop_divisor: 'calendar',              // 'calendar' (days in the month) or 30
};

export const DEFAULT_LEAVE_TYPES = [
  { code: 'CL', name: 'Casual leave', annual_quota: 8, accrual: 'annual', carry_forward_max: 0, encashable: false, paid: true, allow_half_day: true, gender: null, color: '#2f7de1' },
  { code: 'SL', name: 'Sick leave', annual_quota: 8, accrual: 'annual', carry_forward_max: 0, encashable: false, paid: true, allow_half_day: true, gender: null, color: '#e0566b' },
  { code: 'EL', name: 'Earned leave', annual_quota: 15, accrual: 'monthly', carry_forward_max: 30, encashable: true, paid: true, allow_half_day: false, gender: null, color: '#1f9d6b' },
  { code: 'ML', name: 'Maternity leave', annual_quota: 182, accrual: 'annual', carry_forward_max: 0, encashable: false, paid: true, allow_half_day: false, gender: 'female', color: '#a05bd6' },
  { code: 'PL', name: 'Paternity leave', annual_quota: 5, accrual: 'annual', carry_forward_max: 0, encashable: false, paid: true, allow_half_day: false, gender: 'male', color: '#7a6cf0' },
  { code: 'LOP', name: 'Leave without pay', annual_quota: 0, accrual: 'none', carry_forward_max: 0, encashable: false, paid: false, allow_half_day: true, gender: null, color: '#8a8f98' },
];

export const ONBOARDING_CHECKLIST = [
  ['Collect signed offer letter', 'hr'], ['Upload PAN card', 'employee'], ['Upload Aadhaar (masked)', 'employee'], ['Upload photo', 'employee'],
  ['Upload education certificates', 'employee'], ['Upload previous relieving letter', 'employee'], ['Add bank account details', 'employee'],
  ['Create work email and accounts', 'it'], ['Issue laptop and assets', 'it'], ['PF and ESI enrolment', 'hr'], ['Policy handbook acknowledged', 'employee'],
  ['Introduce team and buddy', 'manager'], ['Set 30, 60, 90 day goals', 'manager'],
];

export const EXIT_CHECKLIST = [
  ['Knowledge transfer complete', 'manager'], ['Laptop and assets returned', 'it'], ['Email and system access revoked', 'it'],
  ['Pending expenses settled', 'finance'], ['Exit interview done', 'hr'], ['No dues from all teams', 'hr'],
];
