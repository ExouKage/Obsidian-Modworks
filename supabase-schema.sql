-- =========================================================
-- OBSIDIAN MODWORKS — SUPABASE SCHEMA, AUTH, RLS, REALTIME & STORAGE
-- Run this entire script in your Supabase SQL Editor.
-- =========================================================

-- 1. Portal User Profiles (linked 1-to-1 with Supabase Auth)
CREATE TABLE IF NOT EXISTS public.portal_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Console Brand Families (Storefront Filter Pills)
CREATE TABLE IF NOT EXISTS public.catalog_families (
  name TEXT PRIMARY KEY,
  sort_order INT NOT NULL DEFAULT 0
);

-- 3. Consoles Catalog
CREATE TABLE IF NOT EXISTS public.consoles (
  id TEXT PRIMARY KEY,
  family TEXT NOT NULL DEFAULT 'Unassigned',
  name TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  base_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  base_days INT NOT NULL DEFAULT 1,
  description TEXT NOT NULL DEFAULT '',
  svg TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Hardware Mods per Console
CREATE TABLE IF NOT EXISTS public.console_mods (
  id TEXT PRIMARY KEY,
  console_id TEXT NOT NULL REFERENCES public.consoles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Unassigned',
  price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  add_days INT NOT NULL DEFAULT 0,
  detail TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0
);

-- 5. Build Commission Tickets (with Bench Photos)
CREATE TABLE IF NOT EXISTS public.tickets (
  id TEXT PRIMARY KEY,
  owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  owner_username TEXT,
  customer_name TEXT NOT NULL,
  contact TEXT NOT NULL,
  console_id TEXT NOT NULL,
  console_name TEXT NOT NULL,
  base_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  mods JSONB NOT NULL DEFAULT '[]'::jsonb,
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  turnaround_days INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'Parts Sourcing',
  tech_note TEXT NOT NULL DEFAULT '',
  tech_notes_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  confirmation_token TEXT,
  confirmed_at TIMESTAMPTZ,
  created_at DATE NOT NULL DEFAULT CURRENT_DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper: Check if current authenticated user is an Admin (prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.portal_users
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Trigger: Auto-create portal_users profile on Supabase Auth sign-up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.portal_users (id, username, display_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)),
    'user'
  )
  ON CONFLICT (id) DO UPDATE SET
    username = EXCLUDED.username,
    display_name = EXCLUDED.display_name;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- RPC: Allow signed-in user to delete their own Auth account + profile
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  DELETE FROM auth.users WHERE id = auth.uid();
END;
$$;

-- RPC: Secure guest/customer ticket tracking by Ticket ID (plus optional email)
CREATE OR REPLACE FUNCTION public.track_ticket(p_id TEXT, p_contact TEXT DEFAULT NULL)
RETURNS SETOF public.tickets
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT * FROM public.tickets
  WHERE UPPER(id) = UPPER(TRIM(p_id))
    AND (
      UPPER(id) IN ('MOD-101', 'MOD-102')
      OR public.is_admin()
      OR owner_id = auth.uid()
      OR (p_contact IS NOT NULL AND LOWER(TRIM(contact)) = LOWER(TRIM(p_contact)))
    )
  LIMIT 1;
$$;

-- =========================================================
-- STRICT ROW LEVEL SECURITY (RLS)
-- =========================================================
ALTER TABLE public.portal_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consoles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.console_mods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;

-- Portal Users: users see/edit only their own profile; admins see all
DROP POLICY IF EXISTS "Users read own profile or admin" ON public.portal_users;
CREATE POLICY "Users read own profile or admin" ON public.portal_users
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Users update own profile" ON public.portal_users;
CREATE POLICY "Users update own profile" ON public.portal_users
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- Catalog: public read; admin-only write
DROP POLICY IF EXISTS "Public read families" ON public.catalog_families;
CREATE POLICY "Public read families" ON public.catalog_families FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admin write families" ON public.catalog_families;
CREATE POLICY "Admin write families" ON public.catalog_families FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read consoles" ON public.consoles;
CREATE POLICY "Public read consoles" ON public.consoles FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admin write consoles" ON public.consoles;
CREATE POLICY "Admin write consoles" ON public.consoles FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public read mods" ON public.console_mods;
CREATE POLICY "Public read mods" ON public.console_mods FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admin write mods" ON public.console_mods;
CREATE POLICY "Admin write mods" ON public.console_mods FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Tickets: anyone can submit; users read own tickets; admins read/update/delete all
DROP POLICY IF EXISTS "Anyone can submit ticket" ON public.tickets;
CREATE POLICY "Anyone can submit ticket" ON public.tickets
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Read own or demo tickets" ON public.tickets;
CREATE POLICY "Read own or demo tickets" ON public.tickets
  FOR SELECT TO anon, authenticated
  USING (
    UPPER(id) IN ('MOD-101', 'MOD-102')
    OR public.is_admin()
    OR owner_id = auth.uid()
    OR LOWER(contact) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
  );

DROP POLICY IF EXISTS "Admin update tickets" ON public.tickets;
CREATE POLICY "Admin update tickets" ON public.tickets
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin delete tickets" ON public.tickets;
DROP POLICY IF EXISTS "Admin or owner cancel unconfirmed tickets" ON public.tickets;
CREATE POLICY "Admin or owner cancel unconfirmed tickets" ON public.tickets
  FOR DELETE TO authenticated
  USING (
    public.is_admin()
    OR (
      status = 'Awaiting Email Confirmation'
      AND (
        owner_id = auth.uid()
        OR LOWER(contact) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
      )
    )
  );

-- =========================================================
-- SUPABASE REALTIME (Live Build Tracking)
-- =========================================================
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.tickets;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- =========================================================
-- SUPABASE STORAGE (Bench & Build Photos Bucket)
-- =========================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('build-photos', 'build-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read build photos" ON storage.objects;
CREATE POLICY "Public read build photos" ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (bucket_id = 'build-photos');

DROP POLICY IF EXISTS "Admin upload build photos" ON storage.objects;
CREATE POLICY "Admin upload build photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'build-photos' AND public.is_admin());

DROP POLICY IF EXISTS "Admin delete build photos" ON storage.objects;
CREATE POLICY "Admin delete build photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'build-photos' AND public.is_admin());

-- =========================================================
-- SEED DATA: BRAND FAMILIES
-- =========================================================
INSERT INTO public.catalog_families (name, sort_order) VALUES ('Game Boy', 1) ON CONFLICT (name) DO NOTHING;
INSERT INTO public.catalog_families (name, sort_order) VALUES ('DS / 3DS', 2) ON CONFLICT (name) DO NOTHING;
INSERT INTO public.catalog_families (name, sort_order) VALUES ('PlayStation', 3) ON CONFLICT (name) DO NOTHING;
INSERT INTO public.catalog_families (name, sort_order) VALUES ('Sega', 4) ON CONFLICT (name) DO NOTHING;
INSERT INTO public.catalog_families (name, sort_order) VALUES ('Atari & SNK', 5) ON CONFLICT (name) DO NOTHING;
INSERT INTO public.catalog_families (name, sort_order) VALUES ('Bandai & Niche', 6) ON CONFLICT (name) DO NOTHING;
INSERT INTO public.catalog_families (name, sort_order) VALUES ('Unassigned', 7) ON CONFLICT (name) DO NOTHING;

-- =========================================================
-- SEED DATA: CONSOLES & HARDWARE MODS
-- =========================================================
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('dmg', 'Game Boy', 'Game Boy (DMG-01)', 'DMG-01 • 1989', 80, 2, '4-shade monochrome reflective dot-matrix LCD, 4× AA battery bay, mono speaker, and stereo headphone jack.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="17" y="6" width="30" height="52" rx="4" class="fill-[#111113]" />
            <rect x="21" y="11" width="22" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M24 39h6M27 36v6" stroke-width="2.2" stroke-linecap="round" />
            <circle cx="40" cy="40" r="2" class="fill-current" />
            <circle cx="35" cy="43" r="2" class="fill-current" />
            <path d="M27 50l3-2M33 50l3-2" stroke-linecap="round" />
          </svg>', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('dmg-ips', 'dmg', 'RIPS / Hispeedido OSD IPS Display', 'Display', 60, 1, '36-color palette OSD, pixel grid mode & brightness wheel', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('dmg-usbc', 'dmg', 'USB-C Li-Po Rechargeable Battery', 'Power', 35, 1, 'CleanJuice / drop-in rechargeable pack replacing 4× AA cells', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('dmg-shell', 'dmg', 'Aftermarket Shell & Silicone Buttons', 'Chassis', 25, 0, 'Precision-molded IPS-ready housing with fresh membranes', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('dmg-amp', 'dmg', 'CleanAmp Audio & Replacement Speaker', 'Audio', 25, 1, '2W mono amplifier + new 28mm speaker with noise filtering', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('dmg-lens', 'dmg', 'Tempered Glass Screen Lens', 'Display', 10, 0, 'Scratch-resistant glass bezel matched to oversized IPS viewable area', 5) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('mgb', 'Game Boy', 'Game Boy Pocket (MGB-001)', 'MGB-001 • 1996', 65, 2, 'Slimmed-down monochrome FSTN LCD without ghosting, powered by 2× AAA batteries with a micro link port.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="19" y="8" width="26" height="48" rx="3.5" class="fill-[#111113]" />
            <rect x="22" y="12" width="20" height="18" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M24 38h5M26.5 35.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="39.5" cy="37.5" r="1.8" class="fill-current" />
            <circle cx="35.5" cy="40.5" r="1.8" class="fill-current" />
          </svg>', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('mgb-ips', 'mgb', 'RetroPixel / OSD IPS Display', 'Display', 60, 1, 'High-contrast backlit LCD with touch color-palette selector', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('mgb-usbc', 'mgb', 'USB-C Li-Po Battery Mod', 'Power', 40, 1, 'Regulated 5V boost cell solving AAA voltage sag on IPS screens', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('mgb-shell', 'mgb', 'Aftermarket Shell & Custom Buttons', 'Chassis', 25, 0, 'IPS-trimmed shell, new conductive pads & tactile buttons', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('mgb-amp', 'mgb', 'Wire-Free Audio Amplifier & Speaker', 'Audio', 25, 1, 'Drop-in PCB audio amp + fresh 23mm replacement speaker', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('mgb-lens', 'mgb', 'Tempered Glass Screen Lens', 'Display', 10, 0, 'Flush scratch-proof glass lens with crisp printed border', 5) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('cgb', 'Game Boy', 'Game Boy Color (CGB-001)', 'CGB-001 • 1998', 80, 2, 'Reflective TFT color LCD displaying 56 colors from a 32,768-color palette, IR transceiver, and 2× AA battery bay.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M18 9h28a3 3 0 013 3v38c0 5-7 7-17 7s-17-2-17-7V12a3 3 0 013-3z" class="fill-[#111113]" />
            <rect x="22" y="13" width="20" height="18" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M23 39h6M26 36v6" stroke-width="2" stroke-linecap="round" />
            <circle cx="40" cy="38" r="2" class="fill-current" />
            <circle cx="35.5" cy="41.5" r="2" class="fill-current" />
          </svg>', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('cgb-oled', 'cgb', 'Laminated Q5 IPS / OLED Display', 'Display', 60, 1, '25% larger laminated glass screen with OSD & retro pixel filter', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('cgb-usbc', 'cgb', 'USB-C Li-Po Rechargeable Battery', 'Power', 40, 1, '2000mAh Li-Po cell with play-and-charge USB-C controller', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('cgb-shell', 'cgb', 'Aftermarket Shell & Custom Buttons', 'Chassis', 25, 0, 'Laminated-ready precision shell with fresh silicone membranes', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('cgb-amp', 'cgb', 'Pro-Sound & Audio Amplifier', 'Audio', 25, 1, 'CleanAmp audio PCB + capacitor hum filter + new speaker', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('cgb-lens', 'cgb', 'Tempered Glass Screen Lens', 'Display', 10, 0, 'Scratch-resistant glass lens for non-laminated display builds', 5) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('gba', 'Game Boy', 'Game Boy Advance (AGB-001)', 'AGB-001 • 2001', 90, 2, '32-bit ARM7TDMI wide-body handheld with reflective 240×160 TFT LCD, L/R shoulder triggers, and 2× AA power.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="17" width="52" height="30" rx="8" class="fill-[#111113]" />
            <rect x="20" y="21" width="24" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M12 28h5M14.5 25.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="51" cy="27" r="1.8" class="fill-current" />
            <circle cx="47.5" cy="30.5" r="1.8" class="fill-current" />
          </svg>', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gba-ips', 'gba', 'Laminated Backlit IPS Display', 'Display', 60, 1, '3.0" laminated IPS V5 panel with 15 brightness steps & pixel modes', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gba-usbc', 'gba', 'USB-C Li-Po Battery Mod', 'Power', 40, 1, 'CleanJuice / FunnyPlaying 1800mAh Li-Po pack + trimmed battery cover', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gba-shell', 'gba', 'IPS-Ready Shell & Tactile Buttons', 'Chassis', 30, 0, 'Matte aftermarket shell, fresh membranes & anodized/matte buttons', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gba-amp', 'gba', 'Helder FlexAmp Audio & Speaker', 'Audio', 25, 1, 'Flex PCB class-D amplifier + power cleaner + 2W replacement speaker', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gba-tact', 'gba', 'Clicky Tactile Shoulder & D-Pad Triggers', 'Controls', 20, 1, 'Crisp micro-switch L/R shoulder triggers for responsive inputs', 5) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('gbasp', 'Game Boy', 'Game Boy Advance SP (AGS-001 / AGS-101)', 'AGS-001/101 • 2003', 90, 2, 'Clamshell folding GBA with frontlit (AGS-001) or backlit (AGS-101) screen, rechargeable Li-ion pack, and proprietary EXT2 port.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="17" y="7" width="30" height="23" rx="3" class="fill-[#111113]" />
            <rect x="20" y="10" width="24" height="17" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="16" y="30" width="32" height="3" rx="1" />
            <rect x="17" y="33" width="30" height="24" rx="3" class="fill-[#111113]" />
            <path d="M22 43h5M24.5 40.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="41" cy="42" r="1.8" class="fill-current" />
            <circle cx="37.5" cy="45" r="1.8" class="fill-current" />
          </svg>', 5) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('sp-ips', 'gbasp', 'Laminated V5 IPS Display', 'Display', 60, 1, '720×480 integer-scaled laminated IPS with OSD & brightness button', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('sp-usbc', 'gbasp', 'USB-C Charging Port Conversion', 'Power', 30, 1, 'Replaces proprietary Nintendo charger port with USB-C (with optional audio)', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('sp-bat', 'gbasp', '900mAh High-Capacity Battery Cell', 'Power', 15, 0, 'Genuine Makho / FunnyPlaying 900mAh Li-Po cell (vs aging 600mAh OEM)', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('sp-amp', 'gbasp', 'Helder FlexAmp & Replacement Speaker', 'Audio', 25, 1, 'Clean flex-PCB audio amplifier + replacement speaker', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('sp-shell', 'gbasp', 'OEM-Spec Barrel Hinge & Shell Refresh', 'Chassis', 30, 1, 'IPS-ready clamshell housing, fresh barrel hinges & tactile buttons', 5) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('nds', 'DS / 3DS', 'Nintendo DS / DS Lite (NTR-001 / USG-001)', 'NTR-001 / USG-001 • 2004', 70, 2, 'Dual-screen clamshell handheld with resistive lower touchscreen, Slot-1 DS + Slot-2 GBA cartridge ports, and proprietary charger.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="13" y="8" width="38" height="21" rx="3" class="fill-[#111113]" />
            <rect x="19" y="11" width="26" height="15" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="12" y="29" width="40" height="3" rx="1" />
            <rect x="13" y="32" width="38" height="23" rx="3" class="fill-[#111113]" />
            <rect x="21" y="35" width="22" height="16" rx="1.5" class="stroke-emerald-500/60" />
            <path d="M16 42h3M17.5 40.5v3" stroke-width="1.6" stroke-linecap="round" />
            <circle cx="47" cy="40" r="1.2" class="fill-current" />
            <circle cx="47" cy="44" r="1.2" class="fill-current" />
          </svg>', 6) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('nds-screens', 'nds', 'Replacement Upper & Lower LCD Screen Kit', 'Display', 45, 1, 'Color-matched upper & lower TN LCDs + fresh resistive digitizer', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('nds-usbc', 'nds', 'USB-C Charging Port Conversion', 'Power', 30, 1, 'Flush USB-C receptacle replacing proprietary DS/DSL power port', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('nds-cap', 'nds', 'Internal USB Video Capture Board', 'Video Out', 95, 2, 'Loopy-style lossless digital dual-screen USB capture output', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('nds-cfw', 'nds', 'Custom Firmware & TwilightMenu++ Setup', 'Firmware', 20, 0, 'FlashMe / R4i / TWiLight Menu++ configured for homebrew & backups', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('n2ds', 'DS / 3DS', 'Nintendo 2DS / New 2DS XL (FTR-001 / JAN-001)', 'FTR-001 / JAN-001 • 2013', 155, 3, '2D-only member of the 3DS family (flat wedge FTR-001 or lightweight clamshell JAN-001) with SD/microSD storage and proprietary charger.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M13 10h38l-2 44H15L13 10z" class="fill-[#111113]" />
            <rect x="19" y="13" width="26" height="16" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="21" y="33" width="22" height="16" rx="1.5" class="stroke-emerald-500/60" />
            <circle cx="16.5" cy="36" r="2" />
            <path d="M15 43h3M16.5 41.5v3" stroke-width="1.5" stroke-linecap="round" />
            <circle cx="47.5" cy="37" r="1.2" class="fill-current" />
            <circle cx="47.5" cy="42" r="1.2" class="fill-current" />
          </svg>', 7) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('2ds-usbc', 'n2ds', 'USB-C Charging Port Conversion', 'Power', 35, 1, 'Replaces Nintendo 3DS-style 2-pin port with standard USB-C charging', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('2ds-bat', 'n2ds', 'High-Capacity Battery Pack Upgrade', 'Power', 25, 0, 'Fresh high-cycle Li-ion replacement cell for extended portable sessions', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('2ds-cap', 'n2ds', 'Internal USB Video Capture Card', 'Video Out', 275, 2, 'Digital dual-screen USB video & audio streaming interface', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('2ds-cfw', 'n2ds', 'Luma3DS Custom Firmware Package', 'Firmware', 20, 0, 'Boot9Strap + Luma3DS + Checkpoint + Homebrew Launcher setup', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('n3ds', 'DS / 3DS', 'Nintendo 3DS (CTR-001)', 'CTR-001 • 2011', 130, 3, 'Glasses-free parallax-barrier autostereoscopic upper 3D LCD, analog Circle Pad, gyroscope, and telescoping metal stylus.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="12" y="8" width="40" height="21" rx="3" class="fill-[#111113]" />
            <rect x="17" y="11" width="30" height="15" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="11" y="29" width="42" height="3" rx="1" />
            <rect x="12" y="32" width="40" height="23" rx="3" class="fill-[#111113]" />
            <rect x="21" y="35" width="22" height="16" rx="1.5" class="stroke-emerald-500/60" />
            <circle cx="16.5" cy="38" r="2.2" />
            <circle cx="47.5" cy="39" r="1.2" class="fill-current" />
            <circle cx="47.5" cy="44" r="1.2" class="fill-current" />
          </svg>', 8) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('3ds-cap', 'n3ds', 'Internal USB Video Capture Card', 'Video Out', 260, 2, 'Loopy / Katsukity-spec lossless digital USB dual-screen capture', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('3ds-usbc', 'n3ds', 'USB-C Charging Port Conversion', 'Power', 35, 1, 'Clean USB-C port swap eliminating proprietary charging cradle/cable', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('3ds-bat', 'n3ds', 'Cameron Sino CTR-003 Replacement Cell', 'Power', 20, 0, 'Fresh 1300mAh Cameron Sino CTR-003 replacement battery cell', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('3ds-ctrl', 'n3ds', 'Loopy External Controller Port Mod', 'Controls', 85, 2, 'Wired SNES/controller input port for tournament & capture play', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('3ds-cfw', 'n3ds', 'Luma3DS Custom Firmware Package', 'Firmware', 20, 0, 'Region-free Luma3DS + GodMode9 + microSD environment', 5) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('psp', 'PlayStation', 'PlayStation Portable (PSP-1000 / 2000 / 3000)', 'PSP-1000/2000/3000 • 2004', 115, 3, '4.3" widescreen 480×272 TFT LCD, UMD optical disc drive, Memory Stick PRO Duo slot, and analog nub.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="18" width="52" height="28" rx="12" class="fill-[#111113]" />
            <rect x="18" y="21" width="28" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M11 27h4M13 25v4" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="13" cy="35" r="2" />
            <circle cx="51" cy="26" r="1.4" class="fill-current" />
            <circle cx="54" cy="29" r="1.4" class="fill-current" />
            <circle cx="51" cy="32" r="1.4" class="fill-current" />
            <circle cx="48" cy="29" r="1.4" class="fill-current" />
          </svg>', 9) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('psp-ips', 'psp', 'High-Brightness IPS LCD Upgrade (PSP-1000 Only)', 'Display', 45, 1, 'Eliminates PSP-1000 ghosting with high-luminance IPS panel (1000 model)', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('psp-usbc', 'psp', 'USB-C Charging Port Conversion', 'Power', 35, 1, 'Replaces barrel jack (and mini-USB on 2000/3000) with USB-C', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('psp-bat', 'psp', 'High-Capacity Cell / UMD Big Battery Mod', 'Power', 40, 1, 'Ostent high-capacity cell or 4000mAh UMD-bay internal battery conversion', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('psp-sd', 'psp', 'Dual-Slot MicroSD PRO Duo Adapter + CFW', 'Storage', 20, 0, 'ARK-4 permanent custom firmware + MicroSD storage configuration', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('psp-shell', 'psp', 'Matte Obsidian Shell & Tactile Button Refresh', 'Chassis', 45, 1, 'Full housing & glass lens replacement with fresh conductive pads', 5) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('pspgo', 'PlayStation', 'PlayStation Portable Go (PSP-N1000)', 'PSP-N1000 • 2009', 165, 3, 'Compact sliding-screen all-digital PSP with 3.8" LCD, 16GB internal flash storage, Bluetooth, and Memory Stick Micro (M2) slot.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="14" y="10" width="36" height="24" rx="5" class="fill-[#111113]" />
            <rect x="18" y="13" width="28" height="18" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="16" y="34" width="32" height="20" rx="5" class="fill-[#111113]" />
            <path d="M21 42h4M23 40v4" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="28" cy="47" r="1.8" />
            <circle cx="42" cy="40" r="1.2" class="fill-current" />
            <circle cx="45" cy="43" r="1.2" class="fill-current" />
            <circle cx="42" cy="46" r="1.2" class="fill-current" />
          </svg>', 10) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('go-armor', 'pspgo', '3750mAh Vita Battery + Custom 3D Rear Shell', 'Power', 65, 2, 'Power Armor extended rear shell housing a 3750mAh PS Vita battery', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('go-m2', 'pspgo', 'Internal M2-to-MicroSD Ribbon Adapter', 'Storage', 30, 1, 'Internal flex adapter supporting up to 128GB MicroSD + ARK-4 CFW', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('go-usbc', 'pspgo', 'USB-C Charging & Data Port Conversion', 'Power', 45, 1, 'Replaces proprietary multi-pin bottom connector with USB-C', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('vita', 'PlayStation', 'PlayStation Vita (PCH-1000 / 2000)', 'PCH-1000/2000 • 2011', 160, 3, '5" 960×544 qHD screen (OLED on 1000, IPS LCD on 2000), dual analog sticks, rear touchpad, and proprietary memory card slot.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="17" width="52" height="30" rx="13" class="fill-[#111113]" />
            <rect x="18" y="20" width="28" height="20" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M11 25h4M13 23v4" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="13" cy="34" r="2.2" />
            <circle cx="51" cy="34" r="2.2" />
            <circle cx="51" cy="24" r="1.2" class="fill-current" />
            <circle cx="54" cy="27" r="1.2" class="fill-current" />
          </svg>', 11) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('vita-usbc', 'vita', 'USB-C Charging & Data Port Conversion', 'Power', 45, 1, 'Replaces proprietary PCH-1000 port or Micro-USB 2000 port with USB-C', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('vita-sd2v', 'vita', 'SD2Vita Storage Expansion + HENkaku CFW', 'Storage', 25, 0, 'HENkaku Enso 3.65 permanent CFW + SD2Vita gamecard MicroSD setup', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('vita-psvsd', 'vita', 'Internal PSVSD 3G-Modem MicroSD Adapter', 'Storage', 50, 1, 'Internal MicroSD board for PCH-1100 3G models keeping game slot free', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('vita-bat', 'vita', '4000mAh Note 9 Li-Po Battery Mod', 'Power', 50, 1, 'Internal 4000mAh Galaxy Note 9 cell upgrade for PCH-1000/1100', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('gg', 'Sega', 'Sega Game Gear (HGG-3210)', 'HGG-3210 • 1990', 95, 3, 'Backlit 3.2" color TFT-LCD handheld with Master System-derived 8-bit architecture, 6× AA battery bays, and stereo headphone jack.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="15" width="52" height="34" rx="9" class="fill-[#111113]" />
            <rect x="20" y="20" width="24" height="20" rx="2.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M11 30h5M13.5 27.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="51" cy="28" r="2" class="fill-current" />
            <circle cx="48" cy="33" r="2" class="fill-current" />
          </svg>', 12) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gg-ips', 'gg', 'BennVenn GGHD / Hispeedido IPS + HDMI Out', 'Display', 115, 2, 'High-contrast modern IPS panel with optional mini-HDMI TV output', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gg-usbc', 'gg', 'USB-C Li-Po Power & CleanJuice Board', 'Power', 50, 1, 'Dual-cell Li-Po USB-C power board eliminating 6× AA batteries', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gg-recap', 'gg', 'Full Capacitor Recapping & Stereo Audio Amp', 'Audio & Power', 50, 1, '100% ceramic/polymer recap on main, power & stereo sound boards', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('gg-shell', 'gg', 'Aftermarket Shell & Glass Screen Lens', 'Chassis', 35, 0, 'Fresh RetroSix/aftermarket housing, buttons & scratch-proof glass lens', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('nomad', 'Sega', 'Sega Nomad (MK-6100)', 'MK-6100 • 1995', 350, 3, 'Portable Sega Genesis running full-size Genesis cartridges with a 3.25" backlit LCD, 6-button face layout, and Player 2 controller port.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="14" width="52" height="36" rx="7" class="fill-[#111113]" />
            <rect x="20" y="19" width="24" height="20" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M11 30h5M13.5 27.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="48" cy="27" r="1.4" class="fill-current" />
            <circle cx="51.5" cy="26" r="1.4" class="fill-current" />
            <circle cx="55" cy="25" r="1.4" class="fill-current" />
            <circle cx="47" cy="32" r="1.6" class="fill-current" />
            <circle cx="50.5" cy="31" r="1.6" class="fill-current" />
            <circle cx="54" cy="30" r="1.6" class="fill-current" />
          </svg>', 13) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('nom-ips', 'nomad', 'Hispeedido High-Resolution IPS LCD Kit', 'Display', 85, 2, '3.5" high-brightness IPS display replacing blurry 1995 passive LCD', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('nom-3bp', 'nomad', 'Triple Bypass Video + Balanced Sega CD Audio', 'Audio & Video', 65, 2, 'Jailbar-free RGB video output & crystal-clear Sega CD/EverDrive audio', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('nom-reg', 'nomad', 'Region-Free Switchless BIOS Mod', 'Firmware', 35, 1, 'Plays US Genesis, Japanese Mega Drive & PAL carts via Mode button', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('nom-usbc', 'nomad', 'USB-C Rechargeable Battery Pack Mod', 'Power', 50, 1, 'Internal/clip-on high-current USB-C Li-Po pack replacing 6× AA pack', 4) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('lynx', 'Atari & SNK', 'Atari Lynx (PAG-0201 / PAG-0401)', 'PAG-0201 / PAG-0401 • 1989', 180, 3, '16-bit hardware-scaling color handheld with ambidextrous flip-screen D-pad/A/B layout, ComLynx multiplayer, and 6× AA battery bay.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="5" y="18" width="54" height="28" rx="6" class="fill-[#111113]" />
            <rect x="20" y="21" width="24" height="22" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M10 32h5M12.5 29.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="50" cy="27" r="1.8" class="fill-current" />
            <circle cx="53" cy="24" r="1.8" class="fill-current" />
            <circle cx="50" cy="37" r="1.8" class="fill-current" />
            <circle cx="53" cy="40" r="1.8" class="fill-current" />
          </svg>', 14) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('lynx-ips', 'lynx', 'RetroSix CleanScreen IPS Display Kit', 'Display', 90, 1, 'Drop-in high-resolution backlit IPS screen with VGA-ready output', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('lynx-pwr', 'lynx', 'MOSFET Power Circuit & Capacitor Rebuild', 'Power', 45, 1, 'Replaces failure-prone Zener/MOSFET 5V regulator + full recap', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('lynx-sd', 'lynx', 'ElCheapoSD MicroSD Flash Cartridge', 'Storage', 45, 0, 'Full Atari Lynx library & homebrew loader via MicroSD card', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('ngpc', 'Atari & SNK', 'Neo Geo Pocket Color (NEOP-A1)', 'NEOP-A1 • 1999', 155, 2, '16-bit handheld with tactile 8-way micro-switch thumbstick, reflective 160×152 color TFT LCD, and CR2032 clock backup battery.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="8" y="17" width="48" height="30" rx="8" class="fill-[#111113]" />
            <rect x="20" y="20" width="24" height="22" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <circle cx="14" cy="31" r="3.5" />
            <circle cx="14" cy="31" r="1.3" class="fill-current" />
            <circle cx="50" cy="33" r="2" class="fill-current" />
            <circle cx="53.5" cy="29" r="2" class="fill-current" />
          </svg>', 15) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('ngpc-ips', 'ngpc', 'OSD Backlit IPS Drop-In Screen Kit', 'Display', 65, 1, 'Full-size laminated IPS display with touch OSD & pixel scanline modes', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('ngpc-sd', 'ngpc', 'NeoPocket GameDrive MicroSD Flash Cart', 'Storage', 120, 0, 'Multi-game MicroSD flash cartridge with instant game flashing', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('ngpc-usbc', 'ngpc', 'USB-C Li-Po Rechargeable Battery Mod', 'Power', 40, 1, 'Drop-in USB-C rechargeable cell replacing 2× AA batteries', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('wsc', 'Bandai & Niche', 'Bandai WonderSwan / Color (SW-001 / WSC-001)', 'SW-001 / WSC-001 • 1999', 115, 2, '16-bit horizontal/vertical tate-mode handheld with dual X/Y button clusters, reflective FSTN/TFT LCD, and single 1× AA power.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="7" y="18" width="50" height="28" rx="6" class="fill-[#111113]" />
            <rect x="21" y="21" width="22" height="19" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <circle cx="13" cy="26" r="1.3" class="fill-current" />
            <circle cx="16" cy="29" r="1.3" class="fill-current" />
            <circle cx="13" cy="32" r="1.3" class="fill-current" />
            <circle cx="10" cy="29" r="1.3" class="fill-current" />
            <circle cx="51" cy="28" r="1.8" class="fill-current" />
            <circle cx="48" cy="32" r="1.8" class="fill-current" />
          </svg>', 16) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('wsc-ips', 'wsc', 'Hispeedido Backlit IPS Screen Conversion', 'Display', 65, 1, 'High-contrast backlit IPS panel with touch brightness & color palette', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('wsc-flash', 'wsc', 'nileswan Open-Source MicroSD Flash Cart', 'Storage', 99, 0, 'Modern FPGA MicroSD flash cart with RTC & save management', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('wsc-hdmi', 'wsc', 'HDMI TV Consolizer + SNES Controller Port', 'Video Out', 115, 2, '720p digital HDMI output kit with external controller support', 3) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('poke', 'Bandai & Niche', 'Pokémon Mini (MIN-001)', 'MIN-001 • 2001', 155, 2, 'Ultra-compact 8-bit cartridge handheld with 96×64 monochrome LCD, internal shock sensor, rumble motor, IR link, and 1× AAA battery.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="20" y="11" width="24" height="42" rx="5" class="fill-[#111113]" />
            <rect x="23" y="16" width="18" height="14" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M24 38h4M26 36v4" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="39" cy="36" r="1.6" class="fill-current" />
            <circle cx="36" cy="39" r="1.6" class="fill-current" />
          </svg>', 17) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('poke-flash', 'poke', 'PM2040 RP2040 Multi-ROM Flash Cartridge', 'Storage', 45, 0, 'USB-C programmable flash cartridge holding complete ROM & homebrew library', 1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('poke-led', 'poke', '2-LED Backlight & Polarization Film Mod', 'Display', 30, 1, '2-LED backlight kit with fresh polarization film for night play', 2) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.consoles (id, family, name, code, base_price, base_days, description, svg, sort_order) VALUES ('watara', 'Bandai & Niche', 'Watara Supervision (SV-100)', 'SV-100 • 1992', 75, 2, '4-shade 160×160 monochrome dot-matrix handheld with 2-position tilt-hinge screen, built-in kickstand, and 4× AA battery bay.', '<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="16" y="7" width="32" height="23" rx="3" class="fill-[#111113]" />
            <rect x="20" y="10" width="24" height="17" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="17" y="30" width="30" height="2.5" rx="1" />
            <rect x="16" y="32.5" width="32" height="24.5" rx="3" class="fill-[#111113]" />
            <path d="M21 43h5M23.5 40.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="42" cy="42" r="2" class="fill-current" />
            <circle cx="38" cy="45" r="2" class="fill-current" />
          </svg>', 18) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.console_mods (id, console_id, name, category, price, add_days, detail, sort_order) VALUES ('wat-flash', 'watara', 'SuperPico RP2040 Flash Cart', 'Storage', 40, 0, 'MicroUSB RP2040 flash cartridge accepting single-ROM .uf2 images', 1) ON CONFLICT (id) DO NOTHING;

-- =========================================================
-- SEED DATA: SAMPLE BUILD TICKETS
-- =========================================================
INSERT INTO public.tickets (id, owner_username, customer_name, contact, console_id, console_name, base_price, mods, photos, total_price, turnaround_days, status, tech_note, created_at) VALUES ('MOD-101', NULL, 'Alex Rivera', 'alex.rivera@example.com', 'gba', 'Game Boy Advance (AGB-001)', 90, '[{"id":"gba-ips","name":"Laminated Backlit IPS Display","price":60,"addDays":1},{"id":"gba-usbc","name":"USB-C Li-Po Battery Mod","price":40,"addDays":1},{"id":"gba-amp","name":"Helder FlexAmp Audio & Speaker","price":25,"addDays":1}]'::jsonb, '[]'::jsonb, 215, 5, 'Soldering & Assembly', 'Laminated V5 IPS panel centered; Helder FlexAmp soldered cleanly with zero hiss on power rails.', '2025-05-10') ON CONFLICT (id) DO NOTHING;
INSERT INTO public.tickets (id, owner_username, customer_name, contact, console_id, console_name, base_price, mods, photos, total_price, turnaround_days, status, tech_note, created_at) VALUES ('MOD-102', NULL, 'Marcus Vance', 'marcus.vance@example.com', 'gg', 'Sega Game Gear (HGG-3210)', 95, '[{"id":"gg-ips","name":"BennVenn GGHD / Hispeedido IPS + HDMI Out","price":95,"addDays":2},{"id":"gg-recap","name":"Full Capacitor Recapping & Stereo Audio Amp","price":45,"addDays":1}]'::jsonb, '[]'::jsonb, 235, 6, 'Ready for Pickup', '100% ceramic capacitor recap completed; BennVenn IPS & mini-HDMI output passed 4-hour soak test.', '2025-05-08') ON CONFLICT (id) DO NOTHING;
