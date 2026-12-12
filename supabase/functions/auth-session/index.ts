// Session verification, logout, and password change for the signed-in user.
import { admin, serve, S, HttpError, rpc, authenticate, checkPassword, limit, ipHash, passwordSignIn, event } from "../_shared/core.ts";
serve(async (req, body) => {
  const action = S.str(body.action, "action", 30);
  const ctx = await authenticate(req, { allowAal1: true });
  if (action === "me" || action === "verify") {
    const { data: perms } = await admin.from("permissions").select("key");
    // checked concurrently: one at a time made sign-in wait for ~30 database round trips in a row
    const keys: string[] = (perms ?? []).map((r: any) => r.key); const allowed = await Promise.all(keys.map((k) => ctx.has(k))); const out = keys.filter((_, i) => allowed[i]);
    const p = ctx.profile; // aal2 state is reported so the UI can show the MFA gate; every protected call re-checks it server-side
    return { user: { id: p.id, userId: p.user_code, name: p.full_name, role: p.role, mfaRequired: !!p.mfa_required, phone: p.phone ?? "" }, permissions: out, aal: ctx.aal };
  }
  if (action === "logout") {
    await admin.auth.admin.signOut(ctx.token, "local").catch(() => {});
    await event("logout", "info", ctx.id, ctx.profile.user_code, ctx.id, await ipHash(req));
    return { ok: true };
  }
  if (action === "change-password") {
    const ip = await ipHash(req); await limit("pwchange", ctx.profile.user_code, ip, 900, 6, 30);
    const current = typeof body.current === "string" ? body.current : ""; const next = checkPassword(body.password, ctx.profile.user_code);
    const { data: p } = await admin.from("profiles").select("login_alias").eq("id", ctx.id).single();
    if (!(await passwordSignIn(p!.login_alias, current))) { await event("password_change_failed", "warn", ctx.id, null, ctx.id, ip); throw new HttpError(400, "WRONG_PASSWORD", "Current password is incorrect."); }
    if (current === next) throw new HttpError(400, "WEAK_PASSWORD", "Choose a different password.");
    const { error } = await admin.auth.admin.updateUserById(ctx.id, { password: next });
    if (error) throw new HttpError(400, "WEAK_PASSWORD", "That password was not accepted. Choose a stronger one.");
    await rpc("_bp_kill_sessions", { p_profile: ctx.id, p_block: false, p_wipe: false }); // every other (and this) session ends
    await rpc("bp_account_audit", { p_actor: ctx.id, p_action: "password changed by user", p_target: ctx.id, p_detail: null });
    await event("password_changed", "info", ctx.id, null, ctx.id, ip);
    const s = await passwordSignIn(p!.login_alias, next);
    return { ok: true, session: s ? { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at } : null, needsMfa: !!ctx.profile.mfa_required };
  }
  throw new HttpError(400, "BAD_ACTION", "Unknown action.");
});
