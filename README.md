# Tekpro HRMS: attendance, leave and payroll software for Indian teams

**[Try the live demo](https://tekpro550.github.io/tekpro-hrms-demo/)** with no install and no sign up. Pick Admin, HR, Manager or Employee.

A complete HR system, from offer letter to exit, built with React, Node.js and SQLite. It installs on phones and desktops as a PWA.

![Admin home screen](docs/admin.png)

<img src="docs/employee.png" alt="Employee check in on a phone" width="320">

**Interested in using this for your company?** For a commercial licence from Tekkonnectpro IT Services (Tekpro), email [connect@tekprocloud.com](mailto:connect@tekprocloud.com) or visit [www.tekprocloud.com](https://www.tekprocloud.com).

A product of **Tekkonnectpro IT Services**, sold under the brand **Tekpro**. Copyright (c) 2026 Tekkonnectpro IT Services. All rights reserved. This version ships with made up demo people and data.

Demo data is kept only in your own browser. Reset it with "Reset demo data" under Change server.

## Licence

**Free for internal use only. Not for commercial use.** You may run, try and modify this copy for your own organisation's internal purposes. You may not sell it, host it for others, offer it as a service, or redistribute it. See [LICENSE](LICENSE). For a commercial licence, email [connect@tekprocloud.com](mailto:connect@tekprocloud.com) or visit [www.tekprocloud.com](https://www.tekprocloud.com).

One backend, one web app that installs as a PWA, and one mobile codebase that builds the Android and iOS apps. Everything ships with demo data only. No real employee details are included.

## What it covers

1. **Onboarding:** candidates, offer letters, accept or decline, mark as joined (creates the employee record, login and appointment letter), joining checklist and document uploads with HR verification.
2. **Employee records:** personal, bank and tax details, an individual salary package for each person, revisions, probation confirmation or extension, assets, documents.
3. **Attendance:** check in as Office, Work from home or Field, with location, and request corrections for missed entries. Managers see who has and has not checked in. Monthly calendar and a daily board for HR with map links.
4. **Leave:** leave types and policies, balances, apply and approve, team calendar, holidays, year end carry forward, HR recording leave for an employee.
5. **Payroll (India):** Basic, HRA, special allowance, PF, ESI, Professional Tax, TDS (new regime), monthly runs, adjustments, finalise, payslip PDFs, payroll register and bank transfer CSVs.
6. **HR letters:** offer, appointment, confirmation, yearly increment, annual raise, promotion, salary certificate, experience and relieving letters as PDFs from editable templates. Employees can request letters.
7. **Exit:** resignation, manager and HR acceptance, last working day and notice waiver, clearance checklist, exit interview, full and final settlement with PDF, closing letters.
8. **Admin:** company, attendance and leave policy, payroll and statutory settings, departments, designations, locations (the base city shown on letters), logins and roles, audit log, reports.

Roles: **Admin**, **HR**, **Manager** (approves for direct reports) and **Employee**.

## Where to find things

1. **One person's salary package:** People > Employees > open the person > **Salary package** tab > **Edit salary package**. Set their CTC, basic as a % of CTC, HRA as a % of basic and any fixed monthly allowances (for example internet allowance). Blank fields use the company default.
2. **Everyone's packages in one list:** Settings > **Salary packages**. Each row has **Edit package**, which opens the same editor. Company wide defaults stay in Settings > Payroll and tax.
3. **Increment, annual raise and promotion letters:** in the same editor, pick Yearly increment, Annual raise or Promotion (choose the new designation). Saving records the revision, updates the designation for a promotion and issues the letter as a PDF, which the employee sees under Letters. The button **Increment or promotion** on the Salary package tab opens it directly. Wording is editable in HR letters > Templates.
4. **Roles and reporting managers:** Settings > **Roles and reporting**. Admin sets each person's role (Admin, HR, Manager, Employee). Admin or HR picks who each person reports to, or presses **Reportees** on a manager's row to tick their whole team. People without a login get a **Create login** button there. Loops (A reports to B who reports to A) are blocked.
5. **A manager's team:** managers see their reporters on Home (checked in or not today) and under **My team**.

## Important: statutory rates

PF, ESI, Professional Tax (Karnataka slabs) and TDS slabs are set as defaults in **Settings > Payroll and tax** and in `core/src/defaults.js`. They are starting values only. **Please have your accountant check every rate and slab before running real payroll.** Everything is editable in Settings without code changes.

## Folder layout

| Folder | What it is |
| --- | --- |
| `core` | Shared business logic: API routes, payroll, letters, PDFs, demo data, tests |
| `server` | Node server: JSON API under `/api`, SQLite database, serves the web app |
| `web` | React PWA (admin, HR, manager and employee portal in one app) |
| `mobile` | Capacitor project that wraps the web app as the Android and iOS apps |
| `android-shell` | Small native Android wrapper used to build the test APK without Android Studio |

## Try it in 2 minutes (demo mode, no server)

When the app is not connected to a server it starts in demo mode: tap a role on the sign in screen. Demo data lives only on that device, and **Change server** > **Reset demo data** starts it fresh. Demo logins (password `Demo@1234` for all):

| Role | Email |
| --- | --- |
| Admin | admin@sample.demo |
| HR | hr@sample.demo |
| Manager | manager@sample.demo |
| Employee | employee@sample.demo |

## Run it on a server

Needs **Node.js 22.5 or newer** (it uses the built in `node:sqlite`).

```bash
npm install
npm run build          # builds the web app into web/dist
npm test               # 18 core tests

# First start with demo data:
HRMS_DEMO=1 npm start

# Or first start for real use (creates the company and the first admin):
HRMS_ADMIN_EMAIL=you@yourdomain HRMS_ADMIN_PASSWORD='a strong password' npm start
```

Then open `http://localhost:8080`. A web app served by the server connects to it automatically. The admin and bootstrap variables are only read when the database is new.

### Settings (environment variables)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8080` | Port to listen on |
| `HRMS_DB` | `server/data/hrms.db` | SQLite database file. Back this file up daily |
| `HRMS_WEB` | `web/dist` | Folder of the built web app |
| `CORS_ORIGINS` | `capacitor://localhost,http://localhost,https://localhost,null` | Origins allowed to call the API. Keep these so the mobile apps work, and add your web domain if you host the web app separately |
| `HRMS_DEMO` | unset | `1` loads demo data into a new database |
| `HRMS_ADMIN_EMAIL`, `HRMS_ADMIN_PASSWORD` | unset | First admin login for a new database |
| `HRMS_COMPANY` | `Sample Company Pvt Ltd` | Company name for a new database |
| `VITE_HRMS_SERVER` | unset | Build time only. Set to your server address (for example `https://hr.yourdomain`) before `npm run build` so the web app and mobile apps connect to it by default |

### Going live

1. Run it on any Linux VM (Azure, AWS or your own) behind HTTPS, for example with Nginx or Caddy in front of port 8080. **HTTPS is required** for location check in and for installing the PWA.
2. Keep it running with systemd or pm2, and back up the `HRMS_DB` file every day.
3. Sign in as the admin, fill in **Settings** (company details, locations, departments, leave types, payroll rates), then add employees or candidates.

## Install the web app (PWA)

1. **Android (Chrome):** open the site, then menu > **Install app**.
2. **iPhone (Safari):** open the site, tap **Share** > **Add to Home Screen**.
3. **Desktop (Chrome or Edge):** click the install icon in the address bar.

## Android app

### Test APK (build it yourself)

The build writes `android-shell/build/demo-hrms-debug.apk`, which is signed with a debug key, minimum Android 6.0, target Android 14.

1. Copy the APK to the phone and open it.
2. Allow **Install unknown apps** for your file manager when asked.
3. It opens in demo mode. To use your real server, tap **Change server** on the sign in screen, enter the server address and tap **Connect**.

To rebuild it after changes (needs Java 17 and the Android SDK build tools, no Gradle):

```bash
npm run build && bash android-shell/build.sh
```

The debug key is only for testing. Do not use the debug APK for wide distribution.

### Play Store build (Capacitor)

```bash
VITE_HRMS_SERVER=https://hr.yourdomain npm run build
cd mobile
npm install
npx cap sync android
npx cap open android      # opens Android Studio
```

In Android Studio: **Build > Generate Signed Bundle / APK**, create your release key (keep it safe, you need it for every update), then upload the bundle in Google Play Console. Location permissions are already in the Android manifest.

## iOS app

The iOS project is in `mobile/ios` (Swift Package Manager, no CocoaPods needed). Building it needs:

1. A **Mac** with **Xcode 16 or newer** (or a cloud Mac build service such as Codemagic or Ionic Appflow).
2. An **Apple Developer account** (paid, enrolled in your own company name).

Steps on the Mac:

```bash
npm install
VITE_HRMS_SERVER=https://hr.yourdomain npm run build
cd mobile
npm install
npx cap sync ios
npx cap open ios          # opens Xcode
```

In Xcode:

1. Select the **App** target > **Signing and Capabilities**, choose your team. Change the bundle id `com.demo.hrms` if Apple says it is taken.
2. Plug in an iPhone and press **Run** to test.
3. **Product > Archive**, then **Distribute App** > **App Store Connect** to send it to **TestFlight** for staff testing, then submit for App Store review. For staff only distribution, Apple Business Manager custom apps are another option.

Location, camera and photo permission messages are already in `Info.plist`.

## Security notes

1. Passwords are stored as salted PBKDF2 SHA-256 hashes, sessions use random tokens, and every change is written to the audit log.
2. Each role only sees what it should: employees see their own data, managers see their direct reports, HR and admin see everyone, and only admins change logins and settings.
3. Always run behind HTTPS and restrict `CORS_ORIGINS` to the origins you use.
4. Uploaded documents are stored in the database, so the database backup covers them.

## What has and has not been tested

1. 18 automated tests cover payroll, leave, attendance, letters, salary packages, roles and reporting, and exit logic.
2. An automated walk through opens every screen for each role and runs the main flows end to end (check in, leave, letters, payslips, onboarding, payroll, exit and settlement).
3. The Android APK has **not yet been tried on a real phone**. Please install it on one Android phone first.
4. The iOS app has not been built, because that needs a Mac.
