// Supabase Edge Function: Confirm Build Order via Email Link
// Deploy with: supabase functions deploy confirm-order --no-verify-jwt

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const SITE_URL = Deno.env.get("OBSIDIAN_SITE_URL") || "/";

function htmlPage(title: string, heading: string, body: string, isError = false, trackTicketId = "") {
  const accent = isError ? "#f87171" : "#10b981";
  return new Response(
    `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} — Obsidian Modworks</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#111113;color:#f4f4f6;font-family:Inter,system-ui,sans-serif;padding:24px;">
  <div style="max-width:480px;width:100%;background:#1A1A1E;border:1px solid #2A2A30;border-radius:16px;padding:32px;text-align:center;">
    <div style="font-family:monospace;font-size:12px;letter-spacing:0.12em;color:${accent};margin-bottom:12px;">OBSIDIAN MODWORKS // ORDER VERIFICATION</div>
    <h1 style="font-size:22px;margin:0 0 12px 0;">${heading}</h1>
    <p style="font-size:14px;line-height:1.6;color:#A1A1AA;margin:0 0 24px 0;">${body}</p>
    <a href="${trackTicketId ? `${SITE_URL}${SITE_URL.includes('?') ? '&' : '?'}ticket=${encodeURIComponent(trackTicketId)}` : SITE_URL}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#10b981;color:#111113;font-weight:700;font-size:14px;text-decoration:none;">${trackTicketId ? `Track #${trackTicketId} Live →` : "Return to Storefront"}</a>
  </div>
</body>
</html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" }, status: isError ? 400 : 200 }
  );
}

serve(async (req: Request) => {
  const url = new URL(req.url);
  const ticketId = (url.searchParams.get("id") || "").trim().toUpperCase();
  const token = (url.searchParams.get("token") || "").trim();

  if (!ticketId || !token) {
    return htmlPage("Invalid Link", "Missing Confirmation Details", "This order confirmation link is incomplete. Please use the button inside your Obsidian Modworks email.", true);
  }

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: ticket, error } = await supabaseAdmin
    .from("tickets")
    .select("*")
    .eq("id", ticketId)
    .maybeSingle();

  if (error || !ticket) {
    return htmlPage("Not Found", "Commission Not Found", `We could not find build ticket #${ticketId}.`, true);
  }

  if (ticket.confirmed_at) {
    return htmlPage("Already Confirmed", `Order #${ticketId} Already Confirmed`, `Your ${ticket.console_name} commission is already confirmed and active in our workbench queue.`);
  }

  if (ticket.confirmation_token !== token) {
    return htmlPage("Invalid Token", "Invalid Confirmation Token", "This confirmation link does not match our records.", true);
  }

  const nowIso = new Date().toISOString();
  const history = Array.isArray(ticket.tech_notes_history) ? [...ticket.tech_notes_history] : [];
  history.push({
    note: "Order confirmed via email link. Entered workbench queue for Parts Sourcing.",
    stage: "Parts Sourcing",
    timestamp: nowIso,
  });

  const { error: updateErr } = await supabaseAdmin
    .from("tickets")
    .update({
      confirmed_at: nowIso,
      status: "Parts Sourcing",
      tech_note: "Order confirmed via email link. Component allocation queued.",
      tech_notes_history: history,
      updated_at: nowIso,
    })
    .eq("id", ticketId);

  if (updateErr) {
    return htmlPage("Error", "Could Not Confirm Order", updateErr.message, true);
  }

  return htmlPage(
    "Order Confirmed",
    `Order #${ticketId} Confirmed!`,
    `Your ${ticket.console_name} commission ($${ticket.total_price}) is now confirmed and has entered Parts Sourcing. You can track live progress anytime with #${ticketId} and ${ticket.contact}.`,
    false,
    ticketId
  );
});
