# Admin User Provisioning & MongoDB Atlas Setup

This project includes an admin-only user creation screen at `/admin/users`, backed by `POST /api/auth/managed-users` in [server/routes/auth.js](../server/routes/auth.js).

## What this solves

Public registration (`POST /api/auth/register`) is student-only and always assigns `role: "student"` server-side.

Faculty, warden, and admin accounts can only be created by an authenticated admin through `/api/auth/managed-users`.

## Environment variables

Set these in `.env.local` locally and in your hosting provider (e.g. Vercel Project Settings → Environment Variables):

```env
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=campus_resolve
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
GEMINI_API_KEY=your_gemini_api_key_optional
PORT=5000
```

## Bootstrap the first admin account

Run the seed script once with your chosen admin credentials:

```powershell
$env:ADMIN_NAME="Campus Admin"
$env:ADMIN_EMAIL="admin@campus.edu"
$env:ADMIN_PASSWORD="StrongAdminPassword123"
npm run seed:admin
```

## Managed user rules

`POST /api/auth/managed-users` validates:

- `role` must be `faculty`, `warden`, or `admin`
- `department` is required for `faculty`
- `hostel` is required for `warden` (no `%` or `_` characters)
- `password` must be between 10 and 128 characters

## Role-based complaint access

All complaint queries and mutations are enforced on the Express backend in [server/routes/complaints.js](../server/routes/complaints.js):

- **Students:** can create complaints and view only their own complaints (`createdByUserId`).
- **Faculty:** can view and update non-hostel complaints that are not `Closed` or `Escalated`.
- **Wardens:** can view and update complaints matching their assigned `hostel` (exact case-insensitive match) that are not `Closed` or `Escalated`.
- **Admins:** can view all complaints, escalate, force-close, and provision managed user accounts.

## Production deployment (Vercel)

`vercel.json` routes `/api/(.*)` to the serverless Express entry at `api/index.js` and all frontend routes to `index.html`, with `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy` headers applied.
