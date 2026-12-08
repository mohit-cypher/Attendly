# Attendly

**Secure, location-verified attendance for small teams.**

Attendly is a mobile-first attendance management platform built for offices of up to ~20 people. Employees check in from their own phone with a 6-digit PIN; the server verifies the device, the PIN and the employee's GPS position against the office radius before anything is recorded. Admins get a full control panel for staff, devices, leave, holidays and reports.

It replaces a legacy Google Sheets / Apps Script workflow with a proper database, row-level security and an auditable record of every change.

---

## ✨ Features

### For employees
- **One-tap check-in / check-out** with a 6-digit PIN
- **Geofenced attendance** — only accepted within the office radius (configurable, default 100 m)
- **One registered device per employee**; device changes require admin approval
- **Leave requests** (casual, sick, unpaid) and holiday calendar
- Personal attendance history

### For admins
- **Role-based access** — `super_admin`, `hr_admin`, `employee`
- Staff management (employee code, department, designation, joining date, active status)
- **Device approval workflow** for new or replacement phones
- Leave approval, holiday management, office timings, grace period and minimum hours
- **Audit trail** — every manual attendance correction is logged with admin and reason
- **Activity log** of key actions
- Reports and exports (CSV / Excel / PDF) — *planned*

---

## 🔐 Security design

| Layer | How it's protected |
|---|---|
| Data access | **Row Level Security** on every table — employees see only their own records, admins see all |
| PINs | Stored as **bcrypt hashes** (`pgcrypto`), with failed-attempt counter and temporary lockout |
| Devices | Only a **hashed device credential** is stored; revoked devices are rejected |
| Check-in logic | Runs **server-side** in a Postgres function called from an Edge Function — the client can't fake distance or time |
| Privileged operations | `security definer` functions with a fixed `search_path`; service-role key never leaves the server |
| Accountability | `attendance_audit` and `activity_log` tables record who changed what and when |

---

## 🛠️ Tech stack

| Area | Technology |
|---|---|
| Frontend | React + Vite, Tailwind CSS, installable PWA *(in progress)* |
| Backend | Supabase — PostgreSQL, Auth, Edge Functions (Deno / TypeScript) |
| Hosting | Cloudflare Pages |
| Region | Supabase Mumbai (ap-south-1) |
| Cost | Runs entirely on free tiers |

---

## 🧱 Architecture

```
Employee phone (PWA)
   │  PIN + device credential + GPS
   ▼
Edge Function: mark-attendance   ← verifies the logged-in user
   │
   ▼
Postgres function: mark_attendance()
   ├─ checks PIN hash & lockout
   ├─ checks registered, active device
   ├─ calculates distance to office
   └─ writes attendance (one row per employee per day)
```

### Database tables
`office` · `profiles` · `pins` · `devices` · `device_requests` · `attendance` · `attendance_audit` · `leaves` · `holidays` · `activity_log`

---

## 📁 Project structure

```
Attendly/
├── supabase/
│   ├── schema.sql                     # tables, RLS policies, functions
│   └── functions/
│       └── mark-attendance/index.ts   # check-in / check-out / device registration
└── README.md
```

---

## 🚀 Getting started

1. Create a Supabase project.
2. Open the **SQL Editor** and run `supabase/schema.sql`.
3. Deploy the Edge Function:
   ```bash
   supabase functions deploy mark-attendance
   ```
4. Create the first admin user in Supabase Auth and set their `role` to `super_admin` in `profiles`.
5. Update the `office` row with your office coordinates, radius and timings.

---

## 🗺️ Roadmap

- [x] Database schema with row-level security
- [x] PIN hashing, lockout and device registration
- [x] Geofenced `mark-attendance` Edge Function — deployed and tested
- [ ] React + Vite frontend — employee app (bottom navigation)
- [ ] Admin dashboard (sidebar navigation)
- [ ] Leave and holiday screens
- [ ] Reports and exports (CSV / Excel / PDF)
- [ ] PWA install + deployment to Cloudflare Pages

---

## 📄 License

All rights reserved © Mohit Rathore. Contact for usage permissions.
