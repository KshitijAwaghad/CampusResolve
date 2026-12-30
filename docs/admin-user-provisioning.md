# Admin User Provisioning Setup

This project now includes an admin-only user creation screen at `/admin/users`.

That screen calls a Supabase Edge Function:

- Function name: `create-managed-user`
- Source: `supabase/functions/create-managed-user/index.ts`

## What this solves

Public registration is now student-only.

Faculty, warden, and admin accounts should be created only by an existing admin through a trusted backend flow. The Edge Function handles that securely with the Supabase service role key.

## Frontend env var

Add this to `.env.local`:

```env
VITE_ADMIN_PROVISION_URL=https://YOUR_PROJECT_REF.functions.supabase.co/create-managed-user
```

Example:

```env
VITE_ADMIN_PROVISION_URL=https://your-project-ref.supabase.co/functions/v1/create-managed-user
```

## Edge Function secrets

Set these secrets for the function:

```bash
supabase secrets set SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
supabase secrets set SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
supabase secrets set ALLOWED_ORIGIN=http://localhost:5173
```

For production, set `ALLOWED_ORIGIN` to your real frontend URL instead.

## Deploy steps

1. Install and log in to the Supabase CLI.
2. Link the repo to your Supabase project.
3. Set the function secrets.
4. Deploy the function.

Commands:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase secrets set SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
supabase secrets set SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
supabase secrets set ALLOWED_ORIGIN=http://localhost:5173
supabase functions deploy create-managed-user
```

The function itself still verifies the caller and rejects non-admin users.

## Required Supabase Auth setup

You need at least one existing admin account before this screen can be used.

Create that first admin manually from the Supabase dashboard or a one-time script, and set this trusted server-managed claim:

- `app_metadata.role = "admin"`

Do not rely on `user_metadata.role` for authorization. Users can edit their own user metadata. The provisioning function authorizes only from `app_metadata.role`.

## How the function authorizes requests

The frontend sends the current admin's access token in the `Authorization` header.

The function:

1. validates that token with a normal Supabase client
2. confirms the caller role is `admin`
3. uses the service role key to create the new managed user

## Payload expected by the function

POST body:

```json
{
  "name": "Asha Mehta",
  "email": "asha@example.edu",
  "role": "faculty",
  "department": "Computer Science",
  "hostel": "",
  "password": "TempPass123"
}
```

Rules:

- `role` must be `faculty`, `warden`, or `admin`
- `department` is required for `faculty`
- `hostel` is required for `warden`
- `password` must be between 10 and 128 characters

## What the function stores

The new user is created with:

- `user_metadata.name`
- `user_metadata.department`
- `user_metadata.hostel`
- `app_metadata.role`
- `app_metadata.managed_account = true`
- `app_metadata.created_by_admin`
- for wardens, `app_metadata.hostel`

## Complaint data access

Apply the SQL migrations in `supabase/migrations/` (`202612300001_security_rls.sql` and `202612300002_security_hardening.sql`) to the Supabase project. They enable row-level security, associate complaints with Auth user IDs, validate image payloads and initial fields, and scope student, faculty, warden, and admin access. Existing wardens must also have their assigned hostel set in `app_metadata.hostel`; newly provisioned wardens receive it automatically.

After linking the Supabase CLI to the project, apply them with `supabase db push`.

## Production HTTP security headers

Configure your hosting provider (Vercel, Netlify, Cloudflare Pages, or Nginx) to return:

- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- A `Content-Security-Policy` restricting `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, and allowing only your Supabase project URL (`connect-src`) and Google Fonts (`style-src`/`font-src`).

## Complaint analysis

The Gemini key must be stored as an Edge Function secret, never as a `VITE_` variable:

```bash
supabase secrets set GEMINI_API_KEY=YOUR_GEMINI_API_KEY
supabase secrets set ALLOWED_ORIGIN=http://localhost:5173
supabase functions deploy analyze-complaint
supabase functions deploy create-managed-user
```

The browser calls this authenticated function. If Gemini is unavailable, the client uses its local fallback categorizer.
