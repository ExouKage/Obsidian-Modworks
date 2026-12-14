// Supabase Edge Function: Automated Ticket Confirmation & Ready-for-Pickup Emails
// Deploy with: supabase functions deploy notify-ticket
// Set secret:  supabase secrets set RESEND_API_KEY=re_xxxxxxxxx

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY") || "";
const FROM_EMAIL = Deno.env.get("OBSIDIAN_FROM_EMAIL") || "Obsidian Modworks <onboarding@resend.dev>";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SITE_URL = Deno.env.get("OBSIDIAN_SITE_URL") || "";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ModItem {
  id: string;
  name: string;
  price: number;
  addDays?: number;
}

interface TicketRecord {
  id: string;
  customer_name: string;
  contact: string;
  console_name: string;
  base_price: number;
  mods?: ModItem[];
  total_price: number;
  turnaround_days: number;
  status: string;
  tech_note?: string;
  confirmation_token?: string;
  confirmed_at?: string | null;
  created_at?: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: corsHeaders });
  }

  try {
    const payload = await req.json();
    const type: string = payload.type; // 'INSERT' or 'UPDATE'
    const record: TicketRecord | undefined = payload.record;
    const oldRecord: TicketRecord | undefined = payload.old_record;

    if (!record || !record.contact || !record.contact.includes("@")) {
      return new Response(JSON.stringify({ skipped: true, reason: "No valid email" }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      });
    }

    let subject = "";
    let html = "";

    if (type === "INSERT") {
      const modsList = Array.isArray(record.mods) && record.mods.length > 0
        ? record.mods.map((m) => `<li>${m.name} — <strong>+$${m.price}</strong></li>`).join("")
        : "<li>Stock restoration only (no extra mods)</li>";

      const confirmUrl = record.confirmation_token && SUPABASE_URL
        ? `${SUPABASE_URL}/functions/v1/confirm-order?id=${encodeURIComponent(record.id)}&token=${encodeURIComponent(record.confirmation_token)}`
        : "";

      subject = `Action Required: Confirm Your Obsidian Modworks Order #${record.id}`;
      html = `
        <div style="font-family: Inter, sans-serif; background: #111113; color: #f4f4f6; padding: 28px; border-radius: 14px; border: 1px solid #2A2A30;">
          <div style="font-family: monospace; font-size: 11px; color: #10b981; letter-spacing: 0.1em;">OBSIDIAN MODWORKS // ORDER CONFIRMATION REQUIRED</div>
          <h2 style="color: #f4f4f6; margin: 10px 0 14px 0;">Confirm Your Build Commission #${record.id}</h2>
          <p style="color: #A1A1AA; line-height: 1.6;">Hi ${record.customer_name},</p>
          <p style="color: #A1A1AA; line-height: 1.6;">
            We received your build request. <strong style="color: #fbbf24;">Your order will not enter our workbench queue until you click the Confirm Order button below.</strong>
          </p>

          <div style="background: #1A1A1E; border: 1px solid #2A2A30; border-radius: 10px; padding: 16px; margin: 18px 0;">
            <div style="font-family: monospace; font-size: 12px; color: #10b981; margin-bottom: 8px;">COMMISSION SUMMARY</div>
            <p style="margin: 4px 0;"><strong>Ticket ID:</strong> #${record.id}</p>
            <p style="margin: 4px 0;"><strong>Customer:</strong> ${record.customer_name} (${record.contact})</p>
            <p style="margin: 4px 0;"><strong>Base Console:</strong> ${record.console_name} ($${record.base_price})</p>
            <p style="margin: 8px 0 4px 0;"><strong>Selected Hardware Mods:</strong></p>
            <ul style="margin: 4px 0 10px 18px; color: #E4E4E7;">${modsList}</ul>
            <p style="margin: 4px 0;"><strong>Total Commission:</strong> $${record.total_price}</p>
            <p style="margin: 4px 0;"><strong>Estimated Turnaround:</strong> ${record.turnaround_days} business days</p>
            <p style="margin: 4px 0;"><strong>Date Logged:</strong> ${record.created_at || "Today"}</p>
          </div>

          ${confirmUrl ? `
            <div style="margin: 22px 0;">
              <a href="${confirmUrl}" style="display: inline-block; background: #10b981; color: #111113; font-weight: 700; text-decoration: none; padding: 12px 24px; border-radius: 10px;">
                Confirm Order &amp; Start Build →
              </a>
            </div>
          ` : ""}

          <p style="font-size: 12px; color: #A1A1AA;">
            Save your private Ticket ID <strong>#${record.id}</strong> and email <strong>${record.contact}</strong> to track live bench progress anytime.
          </p>
        </div>
      `;
    } else if (
      type === "UPDATE" &&
      record.status === "Ready for Pickup" &&
      oldRecord?.status !== "Ready for Pickup"
    ) {
      subject = `Your Build #${record.id} is Ready for Pickup!`;
      html = `
        <div style="font-family: Inter, sans-serif; background: #111113; color: #f4f4f6; padding: 28px; border-radius: 14px; border: 1px solid #2A2A30;">
          <div style="font-family: monospace; font-size: 11px; color: #10b981; letter-spacing: 0.1em;">OBSIDIAN MODWORKS // BUILD READY</div>
          <h2 style="color: #10b981; margin: 10px 0 14px 0;">Ticket #${record.id} is Ready for Pickup</h2>
          <p style="color: #A1A1AA;">Hi ${record.customer_name},</p>
          <p style="color: #A1A1AA; line-height: 1.6;">
            Your <strong>${record.console_name}</strong> (Ticket <strong>#${record.id}</strong>, Total <strong>$${record.total_price}</strong>) has passed final 24-hour QA &amp; Stress Testing and is now <strong>Ready for Pickup</strong>.
          </p>
          ${record.tech_note ? `<p style="background: #1A1A1E; padding: 12px; border-radius: 8px; border: 1px solid #2A2A30;"><strong>Technician Note:</strong> ${record.tech_note}</p>` : ""}
          <p style="font-size: 12px; color: #A1A1AA;">View your final build status, note timeline, and bench photos in Track My Build or your Customer Account portal.</p>
          ${SITE_URL ? `<div style="margin-top:16px;"><a href="${SITE_URL}?ticket=${encodeURIComponent(record.id)}&email=${encodeURIComponent(record.contact)}" style="display:inline-block;background:#10b981;color:#111113;font-weight:700;text-decoration:none;padding:10px 18px;border-radius:8px;">Track #${record.id} Live →</a></div>` : ""}
        </div>
      `;
    } else {
      return new Response(JSON.stringify({ skipped: true, reason: "No email trigger matched" }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      });
    }

    if (!RESEND_API_KEY) {
      console.log("[notify-ticket] RESEND_API_KEY not set; would send:", { to: record.contact, subject });
      return new Response(JSON.stringify({ simulated: true, to: record.contact, subject }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      });
    }

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [record.contact],
        subject,
        html,
      }),
    });

    const data = await res.json();
    return new Response(JSON.stringify({ sent: res.ok, data }), {
      headers: { "Content-Type": "application/json" },
      status: res.ok ? 200 : 500,
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      headers: { "Content-Type": "application/json" },
      status: 500,
    });
  }
});
