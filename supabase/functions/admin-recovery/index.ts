// Admin side of password recovery: list, approve (issues a single-use expiring code), reject, cancel.
import { admin, serve, S, HttpError, rpc, authenticate, newCode, hashCode } from "../_shared/core.ts";
const RECOVERY_TTL_MIN = 60;
serve(async (req, body) => {
  const ctx = await authenticate(req); await ctx.require("platform.recovery");
  const a = S.str(body.action, "action", 30);
  if (a === "list") {
    await rpc("bp_expire_recovery", {});
    const { data } = await admin.from("password_recovery_requests").select("id,user_code_entered,status,requested_at,decided_at,decision_note,completed_at,decided_by").order("requested_at", { ascending: false }).limit(200);
    return { requests: data ?? [] };
  }
  const id = S.uuid(body.requestId, "Request");
  if (a === "approve") {
    const code = newCode();
    const userId = await rpc<string>("bp_decide_recovery", { p_actor: ctx.id, p_request: id, p_approve: true, p_note: S.str(body.note, "Note", 300, false), p_hash: await hashCode(code), p_ttl_min: RECOVERY_TTL_MIN });
    return { userId, code, expiresAt: new Date(Date.now() + RECOVERY_TTL_MIN * 60000).toISOString() };
  }
  if (a === "reject") { await rpc("bp_decide_recovery", { p_actor: ctx.id, p_request: id, p_approve: false, p_note: S.str(body.note, "Note", 300, false), p_hash: "-", p_ttl_min: 5 }); return { ok: true }; }
  if (a === "cancel") { await rpc("bp_cancel_recovery", { p_actor: ctx.id, p_request: id }); return { ok: true }; }
  throw new HttpError(400, "BAD_ACTION", "Unknown action.");
});
