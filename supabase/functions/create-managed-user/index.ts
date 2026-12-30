import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

type ManagedRole = "faculty" | "warden" | "admin";

function parseAllowedOrigins(): string[] {
  return (Deno.env.get("ALLOWED_ORIGIN") || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function resolveAllowedOrigin(origin: string | null, allowedOrigins: string[]): string | null {
  if (!origin) return allowedOrigins[0] || null;
  return allowedOrigins.includes(origin) ? origin : null;
}

function jsonResponse(body: Record<string, unknown>, status = 200, allowOrigin: string | null = null) {
  const headers: Record<string, string> = {
    ...corsHeaders,
    "Content-Type": "application/json",
  };
  if (allowOrigin) {
    headers["Access-Control-Allow-Origin"] = allowOrigin;
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function isAllowedRole(role: string): role is ManagedRole {
  return ["faculty", "warden", "admin"].includes(role);
}

Deno.serve(async (req) => {
  const allowedOrigins = parseAllowedOrigins();
  if (allowedOrigins.length === 0) {
    return jsonResponse({ error: "ALLOWED_ORIGIN is not configured." }, 500, null);
  }

  const origin = req.headers.get("origin");
  const matchedOrigin = resolveAllowedOrigin(origin, allowedOrigins);
  if (origin && !matchedOrigin) {
    return jsonResponse({ error: "Origin not allowed." }, 403, null);
  }

  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        ...corsHeaders,
        ...(matchedOrigin ? { "Access-Control-Allow-Origin": matchedOrigin } : {}),
      },
    });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, matchedOrigin);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse(
      { error: "Missing Supabase function secrets. Check SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY." },
      500,
      matchedOrigin
    );
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonResponse({ error: "Missing authorization header." }, 401, matchedOrigin);
  }

  const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: authHeader,
      },
    },
  });

  const {
    data: { user: caller },
    error: callerError,
  } = await callerClient.auth.getUser();

  if (callerError || !caller) {
    return jsonResponse({ error: "Invalid or expired admin session." }, 401, matchedOrigin);
  }

  // Only trust app_metadata, which cannot be modified by end users.
  const callerRole = String(caller.app_metadata?.role || "").toLowerCase();
  if (callerRole !== "admin") {
    return jsonResponse({ error: "Only admins can create managed accounts." }, 403, matchedOrigin);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400, matchedOrigin);
  }

  const name = String(payload.name || "").trim();
  const email = String(payload.email || "").trim().toLowerCase();
  const role = String(payload.role || "").trim().toLowerCase();
  const department = String(payload.department || "").trim();
  const hostel = String(payload.hostel || "").trim();
  const password = String(payload.password || "");

  if (!name || name.length > 120) {
    return jsonResponse({ error: "Name is required and must be 120 characters or fewer." }, 400, matchedOrigin);
  }

  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ error: "A valid email address is required." }, 400, matchedOrigin);
  }

  if (!isAllowedRole(role)) {
    return jsonResponse({ error: "Role must be faculty, warden, or admin." }, 400, matchedOrigin);
  }

  if (password.length < 10 || password.length > 128) {
    return jsonResponse({ error: "Password must be between 10 and 128 characters." }, 400, matchedOrigin);
  }

  if (role === "faculty" && (!department || department.length > 120)) {
    return jsonResponse({ error: "Department is required for faculty accounts." }, 400, matchedOrigin);
  }

  if (role === "warden" && (!hostel || hostel.length > 100 || /[%_]/.test(hostel))) {
    return jsonResponse({ error: "A valid hostel assignment is required for warden accounts." }, 400, matchedOrigin);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data, error } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      name,
      department: role === "faculty" ? department : "",
      hostel: role === "warden" ? hostel : "",
    },
    app_metadata: {
      role,
      managed_account: true,
      hostel: role === "warden" ? hostel : "",
      created_by_admin: caller.id,
    },
  });

  if (error) {
    console.error("Managed user creation failed:", error.message);
    return jsonResponse(
      { error: "Unable to create user account. Verify the email is valid and not already registered." },
      400,
      matchedOrigin
    );
  }

  return jsonResponse(
    {
      user: {
        id: data.user?.id,
        email: data.user?.email,
        role,
      },
    },
    200,
    matchedOrigin
  );
});
