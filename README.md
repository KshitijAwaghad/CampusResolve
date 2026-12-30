# Campus Resolve

A full-stack, AI-powered university grievance management system built with React, Express, MongoDB Atlas, and Google Gemini.

## How to Run Locally

1. **Configure Environment Variables**
   Copy `.env.example` to `.env.local` and set:
   - `MONGODB_URI` (your MongoDB Atlas connection string)
   - `MONGODB_DB_NAME` (defaults to `campus_resolve`)
   - `JWT_SECRET` (at least 16 random characters; 32+ recommended)
   - `GEMINI_API_KEY` (optional; falls back to keyword triage if omitted)

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Create the Initial Admin User**
   ```bash
   $env:ADMIN_EMAIL="admin@campus.edu"
   $env:ADMIN_PASSWORD="StrongAdminPassword123"
   npm run seed:admin
   ```

4. **Start the Development Server (API + Vite Frontend)**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

## Tech Stack
- **Frontend:** React + Vite + Tailwind CSS
- **Backend API:** Node.js + Express (`server/` & `api/index.js` for Vercel)
- **Database:** MongoDB Atlas (`mongodb` driver)
- **Auth:** `httpOnly` JWT cookies + `bcryptjs` password hashing
- **AI Integration:** Google Gemini API (`gemini-flash-lite-latest`)
