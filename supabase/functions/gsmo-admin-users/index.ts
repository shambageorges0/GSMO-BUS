import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Connexion Patron requise." }, 401);

    const authClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Session invalide. Reconnectez-vous." }, 401);

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: patron, error: roleError } = await admin.from("profiles")
      .select("role").eq("id", authData.user.id).maybeSingle();
    if (roleError || String(patron?.role || "").toLowerCase() !== "patron") {
      return reply({ error: "Accès réservé au Patron." }, 403);
    }

    const body = await req.json();
    const action = String(body.action || "");
    const allowed = new Set(["vendeur", "associe", "client"]);

    if (action === "list") {
      const { data: profiles, error } = await admin.from("profiles")
        .select("id,nom,role,photo_url").in("role", [...allowed]).order("nom");
      if (error) throw error;
      const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (usersError) throw usersError;
      const byId = new Map((users.users || []).map((u: any) => [u.id, u]));
      return reply({
        users: (profiles || []).map((p: any) => {
          const u: any = byId.get(p.id);
          const banned = !!u?.banned_until && new Date(u.banned_until).getTime() > Date.now();
          return {
            id: p.id, name: p.nom || u?.user_metadata?.name || "",
            email: u?.email || "", role: p.role, photo_url: p.photo_url || null,
            blocked: banned, banned_until: u?.banned_until || null,
          };
        }),
      });
    }

    if (action === "create") {
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const role = String(body.role || "").toLowerCase();
      if (!name || !email || password.length < 8 || !allowed.has(role)) {
        return reply({ error: "Nom, e-mail, mot de passe (8 caractères minimum) et rôle valide sont obligatoires." }, 400);
      }
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { name },
      });
      if (createError) return reply({ error: createError.message }, 400);
      const { error: profileError } = await admin.from("profiles").upsert(
        { id: created.user.id, nom: name, role }, { onConflict: "id" },
      );
      if (profileError) {
        await admin.auth.admin.deleteUser(created.user.id);
        throw profileError;
      }
      return reply({ success: true, email, role });
    }

    if (["rename", "update", "block", "unblock", "delete"].includes(action)) {
      const id = String(body.id || "");
      if (!id || id === authData.user.id) {
        return reply({ error: "Compte cible invalide. Le compte Patron connecté ne peut pas être modifié ici." }, 400);
      }
      const { data: target, error: targetError } = await admin.from("profiles")
        .select("id,role").eq("id", id).maybeSingle();
      if (targetError) throw targetError;
      if (!target || !allowed.has(String(target.role || "").toLowerCase())) {
        return reply({ error: "Compte introuvable ou opération non autorisée." }, 404);
      }

      if (action === "block" || action === "delete") {
        const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: "876000h" });
        if (error) throw error;
        return reply({ success: true, blocked: true, preserved: true });
      }

      if (action === "unblock") {
        const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: "none" });
        if (error) throw error;
        return reply({ success: true, blocked: false });
      }

      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const role = String(body.role || target.role).toLowerCase();
      const password = String(body.password || "");
      if (!name || !email || !allowed.has(role)) {
        return reply({ error: "Nom, adresse e-mail et rôle valide obligatoires." }, 400);
      }
      if (password && password.length < 8) {
        return reply({ error: "Le nouveau mot de passe doit contenir au moins 8 caractères." }, 400);
      }

      const authUpdate: Record<string, unknown> = {
        email, email_confirm: true, user_metadata: { ...(body.user_metadata || {}), name },
      };
      if (password) authUpdate.password = password;
      const { error: authUpdateError } = await admin.auth.admin.updateUserById(id, authUpdate);
      if (authUpdateError) return reply({ error: authUpdateError.message }, 400);

      const { error: profileUpdateError } = await admin.from("profiles")
        .update({ nom: name, role }).eq("id", id);
      if (profileUpdateError) throw profileUpdateError;
      return reply({ success: true, transferred: role !== target.role, history_preserved: true });
    }

    return reply({ error: "Action inconnue." }, 400);
  } catch (error) {
    console.error("GSMO admin users:", error);
    return reply({ error: error instanceof Error ? error.message : "Erreur serveur." }, 500);
  }
});
