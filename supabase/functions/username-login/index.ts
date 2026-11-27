import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const { username, password } = await req.json();
    if (typeof username !== "string" || typeof password !== "string" ||
        username.trim().length < 3 || username.length > 20 || password.length < 8)
      return json({ error: "Enter a valid username and password." }, 400);

    // Resolve the username privately using the server-only service key.
    const admin = createClient(url, service);
    const { data: profile } = await admin.from("profiles").select("id").ilike("username", username.trim()).maybeSingle();
    if (!profile) return json({ error: "Incorrect username or password." }, 401);
    const { data: account, error: accountError } = await admin.auth.admin.getUserById(profile.id);
    if (accountError || !account.user?.email) return json({ error: "Incorrect username or password." }, 401);

    // Let Supabase Auth verify the password and issue the normal user session.
    const publicClient = createClient(url, anon);
    const { data, error } = await publicClient.auth.signInWithPassword({ email: account.user.email, password });
    if (error || !data.session) return json({ error: "Incorrect username or password." }, 401);
    return json({ session: data.session });
  } catch {
    return json({ error: "Unable to sign in right now. Please try again." }, 500);
  }
});
