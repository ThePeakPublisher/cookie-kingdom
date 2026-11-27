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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Sign in required." }, 401);
    const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return json({ error: "Invalid session." }, 401);

    const admin = createClient(url, service);
    const { data: role } = await admin.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
    if (!role) return json({ error: "Administrator access required." }, 403);

    const body = await req.json();
    if (body.action === "list") {
      const { data: authData, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
      if (listError) throw listError;
      const ids = authData.users.map(u => u.id);
      const [{ data: profiles }, { data: games }] = await Promise.all([
        admin.from("profiles").select("id,username").in("id", ids),
        admin.from("game_state").select("user_id,cookies,high_score").in("user_id", ids),
      ]);
      const users = authData.users.map(u => {
        const p = profiles?.find(x => x.id === u.id);
        const g = games?.find(x => x.user_id === u.id);
        return { id: u.id, email: u.email, username: p?.username ?? "", cookies: g?.cookies ?? 0, high_score: g?.high_score ?? 0 };
      });
      return json({ users });
    }
    if (body.action === "edit") {
      const { user_id, username, cookies, high_score } = body;
      if (typeof user_id !== "string" || typeof username !== "string" || username.trim().length < 3 || username.trim().length > 20 ||
          !Number.isSafeInteger(cookies) || cookies < 0 || !Number.isSafeInteger(high_score) || high_score < 0)
        return json({ error: "Invalid account values." }, 400);
      const { error: pErr } = await admin.from("profiles").update({ username: username.trim() }).eq("id", user_id);
      if (pErr) throw pErr;
      const { error: gErr } = await admin.from("game_state").update({ cookies, high_score }).eq("user_id", user_id);
      if (gErr) throw gErr;
      return json({ success: true });
    }
    if (body.action === "delete") {
      if (typeof body.user_id !== "string" || body.user_id === user.id)
        return json({ error: "Invalid target. You cannot delete your own active admin account here." }, 400);
      const { error } = await admin.auth.admin.deleteUser(body.user_id);
      if (error) throw error;
      return json({ success: true });
    }
    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : "Unexpected server error." }, 500);
  }
});
