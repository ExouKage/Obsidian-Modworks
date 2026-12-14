# Obsidian Modworks — Supabase & Cloudflare Turnstile Setup

Your website includes **Supabase Auth + Strict RLS**, **Realtime live build tracking**, **Storage bench photo uploads**, **Cloudflare Turnstile CAPTCHA**, and **Edge Functions** for email notifications and server-side Turnstile verification.

## 1. Create Your Supabase Project & Run the Schema
1. Go to [supabase.com](https://supabase.com/) and create a free project.
2. Open **SQL Editor** → **New query**.
3. Paste the full contents of `supabase-schema.sql` and click **Run**.

## 2. Create Your Admin Account
1. Open your website and use **Create Account** to register your admin email.
2. In Supabase **Table Editor → `portal_users`**, find your row and change `role` from `user` to `admin`.

## 3. Set Up Cloudflare Turnstile (Real CAPTCHA)
1. Go to [dash.cloudflare.com](https://dash.cloudflare.com/) → **Turnstile** → **Add widget**.
2. Enter your site domain (or `localhost` for local testing), choose **Managed** widget mode, and copy your **Site Key** and **Secret Key**.
3. Enable Turnstile for **Sign In / Create Account** in Supabase:
   - Go to **Authentication → Attack Protection → Enable CAPTCHA protection**, choose **Cloudflare Turnstile**, and paste your **Secret Key**.
4. Deploy the checkout verifier Edge Function:
   ```bash
   supabase functions deploy verify-turnstile-ticket
   supabase secrets set TURNSTILE_SECRET_KEY=YOUR_CLOUDFLARE_SECRET_KEY
   ```

## 4. Connect Your Website
In `supabase-config.js` (or `OBSIDIAN_SUPABASE_CONFIG` in `obsidian-modworks.html`), paste your keys:
```js
window.OBSIDIAN_SUPABASE_CONFIG = {
  url: 'https://YOUR-PROJECT-ID.supabase.co',
  anonKey: 'YOUR-ANON-PUBLIC-KEY',
  turnstileSiteKey: 'YOUR-CLOUDFLARE-SITE-KEY'
};
```

## 5. Enable Automated Email Confirmations & Pickup Alerts (Optional)
1. In Supabase **Authentication → Providers → Email**, enable **Confirm email** (and optionally configure Resend/Brevo SMTP under **Project Settings → Authentication → SMTP Settings**).
2. Deploy both email Edge Functions (`notify-ticket` and `confirm-order`) and attach a **Database Webhook** on `tickets` (`INSERT` and `UPDATE` -> `notify-ticket`):
   ```bash
   supabase functions deploy notify-ticket
   supabase functions deploy confirm-order --no-verify-jwt
   supabase secrets set RESEND_API_KEY=re_your_resend_key OBSIDIAN_SITE_URL=https://your-site-url.com
   ```
