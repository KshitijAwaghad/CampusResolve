<div align="center">

# Campus Resolve

**AI-Powered Campus Grievance & Incident Management Platform**

Smart triage, role-scoped command centers, and end-to-end accountability built with **React**, **Express**, **MongoDB Atlas**, and **Google Gemini**.

![React](https://img.shields.io/badge/React-18-149eca?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB_Atlas-Driver_8-47a248?style=flat-square&logo=mongodb&logoColor=white)
![Google Gemini](https://img.shields.io/badge/Google_Gemini-Flash_Lite-4285f4?style=flat-square&logo=googlegemini&logoColor=white)

</div>

---

## Overview

**Campus Resolve** streamlines campus maintenance, safety, IT, and hostel issue reporting into a unified, accountable workflow. Students submit incidents with optional photo evidence; the backend automatically classifies the category and urgency score with **Google Gemini** (`gemini-flash-lite-latest`, with an automatic keyword fallback) and routes each case to the right stakeholder.

### Key Highlights

- **AI-Assisted Triage:** Server-side classification across 9 categories (`Electrical`, `Network`, `Classroom`, `Security`, `Laboratory`, `Hostel`, `Library`, `Washroom`, `Building`) and `0–100` urgency scoring (`Low`, `Medium`, `High`, `Critical`).
- **Role-Scoped Command Centers:**
  - **Student:** Submit complaints, attach validated photo evidence, track milestone timelines (`Submitted → Assigned → In Progress → Resolved → Closed`), and view resolution proof.
  - **Faculty:** Filter and manage non-hostel campus incidents, claim ownership, update status, and upload resolution proof.
  - **Warden:** Hostel-isolated dashboards (exact hostel matching) for resident complaints and assigned hostel cases.
  - **Admin:** Live analytics dashboard (status breakdown, category distribution, 6-month trend, building × severity heatmap, average resolution time, critical alerts), escalation/force-closure controls, and staff account provisioning.
- **Security-First Design:**
  - `httpOnly`, `SameSite=Lax` JWT session cookies (`jsonwebtoken`) and `bcryptjs` (cost 12) password hashing.
  - Strict server-side RBAC, immutable `Closed`/`Escalated` protections, and student-only public signup.
  - Rate-limited authentication and submission routes (`express-rate-limit`), `helmet` security headers, prompt-injection delimiters, and strict MIME/size image validation (PNG, JPEG, WEBP, GIF ≤ 2 MB).
- **Serverless-Ready:** Runs locally as a unified dev setup (`npm run dev`) and deploys cleanly to Vercel via `api/index.js` and `vercel.json`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, Vite 6, React Router v7, Tailwind CSS, Recharts, Lucide Icons |
| **Backend API** | Node.js, Express 5, `jsonwebtoken`, `bcryptjs`, `helmet`, `express-rate-limit` |
| **Database** | MongoDB Atlas (`mongodb` v8 official driver with connection pooling & indexes) |
| **AI Triage** | Google Gemini API (`gemini-flash-lite-latest`) + deterministic keyword fallback |
| **Deployment** | Vercel (`vercel.json` SPA rewrites, `/api` serverless routing, security headers) |

---

## Project Structure

```text
├── api/
│   └── index.js                 # Vercel serverless entry exporting Express app
├── server/
│   ├── app.js                   # Express app, Helmet, JSON limits, error handler
│   ├── db.js                    # Cached MongoDB Atlas client & index setup
│   ├── env.js                   # Loads .env.local / .env configuration
│   ├── index.js                 # Local API server entry (port 5000)
│   ├── seedAdmin.js             # CLI script to bootstrap an admin user
│   ├── seedDemo.js              # Idempotent demo data seeder for all roles
│   ├── middleware/
│   │   └── auth.js              # httpOnly JWT cookie auth & role guards
│   ├── routes/
│   │   ├── auth.js              # Register, login, logout, /me, managed users
│   │   └── complaints.js        # Role-scoped CRUD, triage, assign, escalate, close
│   └── utils/
│       └── complaintHelpers.js  # Gemini triage, fallback classifier, media validation
├── src/
│   ├── components/              # Layout, route guards, UI primitives, Recharts cards
│   ├── context/                 # AuthContext & ComplaintContext (polling + state)
│   ├── pages/                   # Public, Student, Faculty, Warden, and Admin views
│   ├── routes/AppRoutes.jsx     # Role-protected SPA routing
│   └── utils/                   # API client, image validator, triage utilities
├── docs/
│   └── admin-user-provisioning.md
├── .env.example
└── vercel.json
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=campus_resolve
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
GEMINI_API_KEY=your_gemini_api_key_optional
PORT=5000
```

> **Tip:** Generate a 64-character `JWT_SECRET` locally with:
> ```powershell
> node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
> ```

### 3. Seed Data (Choose One)

**Option A — Populate full recruiter/demo data** *(7 accounts across all roles + 15 realistic complaints across 5 months)*:
```bash
npm run seed:demo
```

**Option B — Bootstrap a single clean Admin account:**
```powershell
$env:ADMIN_EMAIL="admin@campus.edu"
$env:ADMIN_PASSWORD="YourStrongPassword123"
npm run seed:admin
```

### 4. Run Locally

```bash
npm run dev
```

This starts both the Express API (`http://localhost:5000`) and the Vite frontend (`http://localhost:5173`) with `/api` proxying configured automatically.

---

## Demo Accounts *(after `npm run seed:demo`)*

| Role | Email | Password | Scope |
| --- | --- | --- | --- |
| **Admin** | `admin@campusresolve.edu` | `CampusDemo#2026` | Full analytics, escalations, force-close, user provisioning |
| **Faculty** | `faculty@campusresolve.edu` | `CampusDemo#2026` | Non-hostel campus complaints (`Prof. Asha Mehta`) |
| **Warden (Hostel 1)** | `warden1@campusresolve.edu` | `CampusDemo#2026` | Hostel 1 complaints only (`Mr. Vikram Deshmukh`) |
| **Warden (Hostel 2)** | `warden2@campusresolve.edu` | `CampusDemo#2026` | Hostel 2 complaints only (`Ms. Sunita Kulkarni`) |
| **Student** | `student@campusresolve.edu` | `CampusDemo#2026` | Personal complaint tracking & submission (`Aarav Sharma`) |

---

## API Endpoints

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Verify API & MongoDB Atlas connectivity |
| `POST` | `/api/auth/register` | Public | Student-only self-registration |
| `POST` | `/api/auth/login` | Public | Authenticate & set `httpOnly` JWT cookie |
| `POST` | `/api/auth/logout` | Public | Clear session cookie |
| `GET` | `/api/auth/me` | Authenticated | Return current authenticated user |
| `POST` | `/api/auth/managed-users` | Admin | Provision Faculty, Warden, or Admin accounts |
| `POST` | `/api/ai/generate` | Authenticated | Classify complaint category & urgency via Gemini |
| `GET` | `/api/complaints` | Authenticated | Fetch role-scoped complaints |
| `POST` | `/api/complaints` | Student | Submit complaint with server-side AI triage |
| `PATCH` | `/api/complaints/:id/assign` | Staff / Admin | Claim or assign complaint |
| `PATCH` | `/api/complaints/:id/status` | Staff / Admin | Update status (`In Progress`, `Resolved`, etc.) |
| `PATCH` | `/api/complaints/:id/proof` | Staff / Admin | Attach or remove resolution proof image |
| `PATCH` | `/api/complaints/:id/escalate` | Admin | Escalate a complaint |
| `PATCH` | `/api/complaints/:id/close` | Admin | Force-close a complaint |

---

## Deploying to Vercel

1. Add `MONGODB_URI`, `MONGODB_DB_NAME`, `JWT_SECRET`, and (optionally) `GEMINI_API_KEY` in **Vercel → Project Settings → Environment Variables**.
2. In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0` so Vercel serverless functions can connect.
3. Deploy — [vercel.json](file:///S:/Projects/Campus%20Resolve/vercel.json) automatically routes `/api/*` to [api/index.js](file:///S:/Projects/Campus%20Resolve/api/index.js), rewrites frontend routes to `index.html`, and applies HTTP security headers.

For detailed user-provisioning and security notes, see [docs/admin-user-provisioning.md](file:///S:/Projects/Campus%20Resolve/docs/admin-user-provisioning.md).
