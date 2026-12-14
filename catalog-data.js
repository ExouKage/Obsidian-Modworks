
const _memStorage = {};
const safeStorage = {
  getItem(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return Object.prototype.hasOwnProperty.call(_memStorage, key) ? _memStorage[key] : null;
    }
  },
  setItem(key, val) {
    _memStorage[key] = String(val);
    try {
      window.localStorage.setItem(key, String(val));
    } catch (e) {}
  },
  removeItem(key) {
    delete _memStorage[key];
    try {
      window.localStorage.removeItem(key);
    } catch (e) {}
  }
};

// =========================================================
// OBSIDIAN MODWORKS — SHARED CATALOG, CONSTANTS & HELPERS
// =========================================================

const STORAGE_KEY = 'obsidian_mod_tickets';
const INIT_FLAG_KEY = 'obsidian_mod_initialized';
const SESSION_KEY = 'obsidian_mod_session';
const CATALOG_STORAGE_KEY = 'obsidian_mod_catalog';
const DEFAULT_FILTER = 'Unassigned';
const REGISTERED_USERS_KEY = 'obsidian_mod_registered_users';

function loadRegisteredUsers() {
  try {
    const raw = safeStorage.getItem(REGISTERED_USERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveRegisteredUsers(users) {
  safeStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(users || []));
}

function getAllPortalUsers() {
  return [...PORTAL_USERS, ...loadRegisteredUsers()];
}

const PORTAL_USERS = [
  {
    username: 'admin@obsidian.local',
    aliases: ['admin', 'tech'],
    password: 'admin123',
    role: 'admin',
    displayName: 'Chief Bench Admin'
  },
  {
    username: 'user@obsidian.local',
    aliases: ['user', 'customer'],
    password: 'user123',
    role: 'user',
    displayName: 'Alex Rivera (Normal User)'
  }
];

const PIPELINE_STAGES = [
  'Parts Sourcing',
  'Soldering & Assembly',
  'QA & Stress Testing',
  'Ready for Pickup'
];

const MOD_CATEGORIES = [
  'Display',
  'Power',
  'Chassis',
  'Audio',
  'Controls',
  'Video Out',
  'Firmware',
  'Storage',
  'Audio & Power',
  'Audio & Video',
  'Unassigned'
];

const SVG_PRESETS = {
  vertical: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
              <rect x="17" y="6" width="30" height="52" rx="4" class="fill-[#111113]" />
              <rect x="21" y="11" width="22" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
              <path d="M24 39h6M27 36v6" stroke-width="2.2" stroke-linecap="round" />
              <circle cx="40" cy="40" r="2" class="fill-current" />
              <circle cx="35" cy="43" r="2" class="fill-current" />
            </svg>`,
  landscape: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
               <rect x="6" y="17" width="52" height="30" rx="8" class="fill-[#111113]" />
               <rect x="20" y="21" width="24" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
               <path d="M12 28h5M14.5 25.5v5" stroke-width="2" stroke-linecap="round" />
               <circle cx="51" cy="27" r="1.8" class="fill-current" />
               <circle cx="47.5" cy="30.5" r="1.8" class="fill-current" />
             </svg>`,
  clamshell: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
               <rect x="17" y="7" width="30" height="23" rx="3" class="fill-[#111113]" />
               <rect x="20" y="10" width="24" height="17" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
               <rect x="16" y="30" width="32" height="3" rx="1" />
               <rect x="17" y="33" width="30" height="24" rx="3" class="fill-[#111113]" />
               <path d="M22 43h5M24.5 40.5v5" stroke-width="2" stroke-linecap="round" />
               <circle cx="41" cy="42" r="1.8" class="fill-current" />
               <circle cx="37.5" cy="45" r="1.8" class="fill-current" />
             </svg>`,
  widescreen: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
                <rect x="6" y="18" width="52" height="28" rx="12" class="fill-[#111113]" />
                <rect x="18" y="21" width="28" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
                <path d="M11 27h4M13 25v4" stroke-width="1.8" stroke-linecap="round" />
                <circle cx="13" cy="35" r="2" />
                <circle cx="51" cy="26" r="1.4" class="fill-current" />
                <circle cx="54" cy="29" r="1.4" class="fill-current" />
              </svg>`
};

const DEFAULT_CONSOLE_FAMILIES = [
  'Game Boy',
  'DS / 3DS',
  'PlayStation',
  'Sega',
  'Atari & SNK',
  'Bandai & Niche',
  'Unassigned'
];

const DEFAULT_CONSOLE_CATALOG = [
  // ===================== GAME BOY FAMILY (5) =====================
  {
    id: 'dmg',
    family: 'Game Boy',
    name: 'Game Boy (DMG-01)',
    code: 'DMG-01 • 1989',
    basePrice: 80,
    baseDays: 2,
    description: '4-shade monochrome reflective dot-matrix LCD, 4× AA battery bay, mono speaker, and stereo headphone jack.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="17" y="6" width="30" height="52" rx="4" class="fill-[#111113]" />
            <rect x="21" y="11" width="22" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M24 39h6M27 36v6" stroke-width="2.2" stroke-linecap="round" />
            <circle cx="40" cy="40" r="2" class="fill-current" />
            <circle cx="35" cy="43" r="2" class="fill-current" />
            <path d="M27 50l3-2M33 50l3-2" stroke-linecap="round" />
          </svg>`,
    mods: [
      { id: 'dmg-ips', name: 'RIPS / Hispeedido OSD IPS Display', category: 'Display', price: 60, addDays: 1, detail: '36-color palette OSD, pixel grid mode & brightness wheel' },
      { id: 'dmg-usbc', name: 'USB-C Li-Po Rechargeable Battery', category: 'Power', price: 35, addDays: 1, detail: 'CleanJuice / drop-in rechargeable pack replacing 4× AA cells' },
      { id: 'dmg-shell', name: 'Aftermarket Shell & Silicone Buttons', category: 'Chassis', price: 25, addDays: 0, detail: 'Precision-molded IPS-ready housing with fresh membranes' },
      { id: 'dmg-amp', name: 'CleanAmp Audio & Replacement Speaker', category: 'Audio', price: 25, addDays: 1, detail: '2W mono amplifier + new 28mm speaker with noise filtering' },
      { id: 'dmg-lens', name: 'Tempered Glass Screen Lens', category: 'Display', price: 10, addDays: 0, detail: 'Scratch-resistant glass bezel matched to oversized IPS viewable area' }
    ]
  },
  {
    id: 'mgb',
    family: 'Game Boy',
    name: 'Game Boy Pocket (MGB-001)',
    code: 'MGB-001 • 1996',
    basePrice: 65,
    baseDays: 2,
    description: 'Slimmed-down monochrome FSTN LCD without ghosting, powered by 2× AAA batteries with a micro link port.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="19" y="8" width="26" height="48" rx="3.5" class="fill-[#111113]" />
            <rect x="22" y="12" width="20" height="18" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M24 38h5M26.5 35.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="39.5" cy="37.5" r="1.8" class="fill-current" />
            <circle cx="35.5" cy="40.5" r="1.8" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'mgb-ips', name: 'RetroPixel / OSD IPS Display', category: 'Display', price: 60, addDays: 1, detail: 'High-contrast backlit LCD with touch color-palette selector' },
      { id: 'mgb-usbc', name: 'USB-C Li-Po Battery Mod', category: 'Power', price: 40, addDays: 1, detail: 'Regulated 5V boost cell solving AAA voltage sag on IPS screens' },
      { id: 'mgb-shell', name: 'Aftermarket Shell & Custom Buttons', category: 'Chassis', price: 25, addDays: 0, detail: 'IPS-trimmed shell, new conductive pads & tactile buttons' },
      { id: 'mgb-amp', name: 'Wire-Free Audio Amplifier & Speaker', category: 'Audio', price: 25, addDays: 1, detail: 'Drop-in PCB audio amp + fresh 23mm replacement speaker' },
      { id: 'mgb-lens', name: 'Tempered Glass Screen Lens', category: 'Display', price: 10, addDays: 0, detail: 'Flush scratch-proof glass lens with crisp printed border' }
    ]
  },
  {
    id: 'cgb',
    family: 'Game Boy',
    name: 'Game Boy Color (CGB-001)',
    code: 'CGB-001 • 1998',
    basePrice: 80,
    baseDays: 2,
    description: 'Reflective TFT color LCD displaying 56 colors from a 32,768-color palette, IR transceiver, and 2× AA battery bay.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M18 9h28a3 3 0 013 3v38c0 5-7 7-17 7s-17-2-17-7V12a3 3 0 013-3z" class="fill-[#111113]" />
            <rect x="22" y="13" width="20" height="18" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M23 39h6M26 36v6" stroke-width="2" stroke-linecap="round" />
            <circle cx="40" cy="38" r="2" class="fill-current" />
            <circle cx="35.5" cy="41.5" r="2" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'cgb-oled', name: 'Laminated Q5 IPS / OLED Display', category: 'Display', price: 60, addDays: 1, detail: '25% larger laminated glass screen with OSD & retro pixel filter' },
      { id: 'cgb-usbc', name: 'USB-C Li-Po Rechargeable Battery', category: 'Power', price: 40, addDays: 1, detail: '2000mAh Li-Po cell with play-and-charge USB-C controller' },
      { id: 'cgb-shell', name: 'Aftermarket Shell & Custom Buttons', category: 'Chassis', price: 25, addDays: 0, detail: 'Laminated-ready precision shell with fresh silicone membranes' },
      { id: 'cgb-amp', name: 'Pro-Sound & Audio Amplifier', category: 'Audio', price: 25, addDays: 1, detail: 'CleanAmp audio PCB + capacitor hum filter + new speaker' },
      { id: 'cgb-lens', name: 'Tempered Glass Screen Lens', category: 'Display', price: 10, addDays: 0, detail: 'Scratch-resistant glass lens for non-laminated display builds' }
    ]
  },
  {
    id: 'gba',
    family: 'Game Boy',
    name: 'Game Boy Advance (AGB-001)',
    code: 'AGB-001 • 2001',
    basePrice: 90,
    baseDays: 2,
    description: '32-bit ARM7TDMI wide-body handheld with reflective 240×160 TFT LCD, L/R shoulder triggers, and 2× AA power.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="17" width="52" height="30" rx="8" class="fill-[#111113]" />
            <rect x="20" y="21" width="24" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M12 28h5M14.5 25.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="51" cy="27" r="1.8" class="fill-current" />
            <circle cx="47.5" cy="30.5" r="1.8" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'gba-ips', name: 'Laminated Backlit IPS Display', category: 'Display', price: 60, addDays: 1, detail: '3.0" laminated IPS V5 panel with 15 brightness steps & pixel modes' },
      { id: 'gba-usbc', name: 'USB-C Li-Po Battery Mod', category: 'Power', price: 40, addDays: 1, detail: 'CleanJuice / FunnyPlaying 1800mAh Li-Po pack + trimmed battery cover' },
      { id: 'gba-shell', name: 'IPS-Ready Shell & Tactile Buttons', category: 'Chassis', price: 30, addDays: 0, detail: 'Matte aftermarket shell, fresh membranes & anodized/matte buttons' },
      { id: 'gba-amp', name: 'Helder FlexAmp Audio & Speaker', category: 'Audio', price: 25, addDays: 1, detail: 'Flex PCB class-D amplifier + power cleaner + 2W replacement speaker' },
      { id: 'gba-tact', name: 'Clicky Tactile Shoulder & D-Pad Triggers', category: 'Controls', price: 20, addDays: 1, detail: 'Crisp micro-switch L/R shoulder triggers for responsive inputs' }
    ]
  },
  {
    id: 'gbasp',
    family: 'Game Boy',
    name: 'Game Boy Advance SP (AGS-001 / AGS-101)',
    code: 'AGS-001/101 • 2003',
    basePrice: 90,
    baseDays: 2,
    description: 'Clamshell folding GBA with frontlit (AGS-001) or backlit (AGS-101) screen, rechargeable Li-ion pack, and proprietary EXT2 port.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="17" y="7" width="30" height="23" rx="3" class="fill-[#111113]" />
            <rect x="20" y="10" width="24" height="17" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="16" y="30" width="32" height="3" rx="1" />
            <rect x="17" y="33" width="30" height="24" rx="3" class="fill-[#111113]" />
            <path d="M22 43h5M24.5 40.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="41" cy="42" r="1.8" class="fill-current" />
            <circle cx="37.5" cy="45" r="1.8" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'sp-ips', name: 'Laminated V5 IPS Display', category: 'Display', price: 60, addDays: 1, detail: '720×480 integer-scaled laminated IPS with OSD & brightness button' },
      { id: 'sp-usbc', name: 'USB-C Charging Port Conversion', category: 'Power', price: 30, addDays: 1, detail: 'Replaces proprietary Nintendo charger port with USB-C (with optional audio)' },
      { id: 'sp-bat', name: '900mAh High-Capacity Battery Cell', category: 'Power', price: 15, addDays: 0, detail: 'Genuine Makho / FunnyPlaying 900mAh Li-Po cell (vs aging 600mAh OEM)' },
      { id: 'sp-amp', name: 'Helder FlexAmp & Replacement Speaker', category: 'Audio', price: 25, addDays: 1, detail: 'Clean flex-PCB audio amplifier + replacement speaker' },
      { id: 'sp-shell', name: 'OEM-Spec Barrel Hinge & Shell Refresh', category: 'Chassis', price: 30, addDays: 1, detail: 'IPS-ready clamshell housing, fresh barrel hinges & tactile buttons' }
    ]
  },

  // ===================== DS / 3DS FAMILY (3) =====================
  {
    id: 'nds',
    family: 'DS / 3DS',
    name: 'Nintendo DS / DS Lite (NTR-001 / USG-001)',
    code: 'NTR-001 / USG-001 • 2004',
    basePrice: 70,
    baseDays: 2,
    description: 'Dual-screen clamshell handheld with resistive lower touchscreen, Slot-1 DS + Slot-2 GBA cartridge ports, and proprietary charger.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="13" y="8" width="38" height="21" rx="3" class="fill-[#111113]" />
            <rect x="19" y="11" width="26" height="15" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="12" y="29" width="40" height="3" rx="1" />
            <rect x="13" y="32" width="38" height="23" rx="3" class="fill-[#111113]" />
            <rect x="21" y="35" width="22" height="16" rx="1.5" class="stroke-emerald-500/60" />
            <path d="M16 42h3M17.5 40.5v3" stroke-width="1.6" stroke-linecap="round" />
            <circle cx="47" cy="40" r="1.2" class="fill-current" />
            <circle cx="47" cy="44" r="1.2" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'nds-screens', name: 'Replacement Upper & Lower LCD Screen Kit', category: 'Display', price: 45, addDays: 1, detail: 'Color-matched upper & lower TN LCDs + fresh resistive digitizer' },
      { id: 'nds-usbc', name: 'USB-C Charging Port Conversion', category: 'Power', price: 30, addDays: 1, detail: 'Flush USB-C receptacle replacing proprietary DS/DSL power port' },
      { id: 'nds-cap', name: 'Internal USB Video Capture Board', category: 'Video Out', price: 95, addDays: 2, detail: 'Loopy-style lossless digital dual-screen USB capture output' },
      { id: 'nds-cfw', name: 'Custom Firmware & TwilightMenu++ Setup', category: 'Firmware', price: 20, addDays: 0, detail: 'FlashMe / R4i / TWiLight Menu++ configured for homebrew & backups' }
    ]
  },
  {
    id: 'n2ds',
    family: 'DS / 3DS',
    name: 'Nintendo 2DS / New 2DS XL (FTR-001 / JAN-001)',
    code: 'FTR-001 / JAN-001 • 2013',
    basePrice: 155,
    baseDays: 3,
    description: '2D-only member of the 3DS family (flat wedge FTR-001 or lightweight clamshell JAN-001) with SD/microSD storage and proprietary charger.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <path d="M13 10h38l-2 44H15L13 10z" class="fill-[#111113]" />
            <rect x="19" y="13" width="26" height="16" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="21" y="33" width="22" height="16" rx="1.5" class="stroke-emerald-500/60" />
            <circle cx="16.5" cy="36" r="2" />
            <path d="M15 43h3M16.5 41.5v3" stroke-width="1.5" stroke-linecap="round" />
            <circle cx="47.5" cy="37" r="1.2" class="fill-current" />
            <circle cx="47.5" cy="42" r="1.2" class="fill-current" />
          </svg>`,
    mods: [
      { id: '2ds-usbc', name: 'USB-C Charging Port Conversion', category: 'Power', price: 35, addDays: 1, detail: 'Replaces Nintendo 3DS-style 2-pin port with standard USB-C charging' },
      { id: '2ds-bat', name: 'High-Capacity Battery Pack Upgrade', category: 'Power', price: 25, addDays: 0, detail: 'Fresh high-cycle Li-ion replacement cell for extended portable sessions' },
      { id: '2ds-cap', name: 'Internal USB Video Capture Card', category: 'Video Out', price: 275, addDays: 2, detail: 'Digital dual-screen USB video & audio streaming interface' },
      { id: '2ds-cfw', name: 'Luma3DS Custom Firmware Package', category: 'Firmware', price: 20, addDays: 0, detail: 'Boot9Strap + Luma3DS + Checkpoint + Homebrew Launcher setup' }
    ]
  },
  {
    id: 'n3ds',
    family: 'DS / 3DS',
    name: 'Nintendo 3DS (CTR-001)',
    code: 'CTR-001 • 2011',
    basePrice: 130,
    baseDays: 3,
    description: 'Glasses-free parallax-barrier autostereoscopic upper 3D LCD, analog Circle Pad, gyroscope, and telescoping metal stylus.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="12" y="8" width="40" height="21" rx="3" class="fill-[#111113]" />
            <rect x="17" y="11" width="30" height="15" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="11" y="29" width="42" height="3" rx="1" />
            <rect x="12" y="32" width="40" height="23" rx="3" class="fill-[#111113]" />
            <rect x="21" y="35" width="22" height="16" rx="1.5" class="stroke-emerald-500/60" />
            <circle cx="16.5" cy="38" r="2.2" />
            <circle cx="47.5" cy="39" r="1.2" class="fill-current" />
            <circle cx="47.5" cy="44" r="1.2" class="fill-current" />
          </svg>`,
    mods: [
      { id: '3ds-cap', name: 'Internal USB Video Capture Card', category: 'Video Out', price: 260, addDays: 2, detail: 'Loopy / Katsukity-spec lossless digital USB dual-screen capture' },
      { id: '3ds-usbc', name: 'USB-C Charging Port Conversion', category: 'Power', price: 35, addDays: 1, detail: 'Clean USB-C port swap eliminating proprietary charging cradle/cable' },
      { id: '3ds-bat', name: 'Cameron Sino CTR-003 Replacement Cell', category: 'Power', price: 20, addDays: 0, detail: 'Fresh 1300mAh Cameron Sino CTR-003 replacement battery cell' },
      { id: '3ds-ctrl', name: 'Loopy External Controller Port Mod', category: 'Controls', price: 85, addDays: 2, detail: 'Wired SNES/controller input port for tournament & capture play' },
      { id: '3ds-cfw', name: 'Luma3DS Custom Firmware Package', category: 'Firmware', price: 20, addDays: 0, detail: 'Region-free Luma3DS + GodMode9 + microSD environment' }
    ]
  },

  // ===================== PLAYSTATION FAMILY (3) =====================
  {
    id: 'psp',
    family: 'PlayStation',
    name: 'PlayStation Portable (PSP-1000 / 2000 / 3000)',
    code: 'PSP-1000/2000/3000 • 2004',
    basePrice: 115,
    baseDays: 3,
    description: '4.3" widescreen 480×272 TFT LCD, UMD optical disc drive, Memory Stick PRO Duo slot, and analog nub.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="18" width="52" height="28" rx="12" class="fill-[#111113]" />
            <rect x="18" y="21" width="28" height="19" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M11 27h4M13 25v4" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="13" cy="35" r="2" />
            <circle cx="51" cy="26" r="1.4" class="fill-current" />
            <circle cx="54" cy="29" r="1.4" class="fill-current" />
            <circle cx="51" cy="32" r="1.4" class="fill-current" />
            <circle cx="48" cy="29" r="1.4" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'psp-ips', name: 'High-Brightness IPS LCD Upgrade (PSP-1000 Only)', category: 'Display', price: 45, addDays: 1, detail: 'Eliminates PSP-1000 ghosting with high-luminance IPS panel (1000 model)' },
      { id: 'psp-usbc', name: 'USB-C Charging Port Conversion', category: 'Power', price: 35, addDays: 1, detail: 'Replaces barrel jack (and mini-USB on 2000/3000) with USB-C' },
      { id: 'psp-bat', name: 'High-Capacity Cell / UMD Big Battery Mod', category: 'Power', price: 40, addDays: 1, detail: 'Ostent high-capacity cell or 4000mAh UMD-bay internal battery conversion' },
      { id: 'psp-sd', name: 'Dual-Slot MicroSD PRO Duo Adapter + CFW', category: 'Storage', price: 20, addDays: 0, detail: 'ARK-4 permanent custom firmware + MicroSD storage configuration' },
      { id: 'psp-shell', name: 'Matte Obsidian Shell & Tactile Button Refresh', category: 'Chassis', price: 45, addDays: 1, detail: 'Full housing & glass lens replacement with fresh conductive pads' }
    ]
  },
  {
    id: 'pspgo',
    family: 'PlayStation',
    name: 'PlayStation Portable Go (PSP-N1000)',
    code: 'PSP-N1000 • 2009',
    basePrice: 165,
    baseDays: 3,
    description: 'Compact sliding-screen all-digital PSP with 3.8" LCD, 16GB internal flash storage, Bluetooth, and Memory Stick Micro (M2) slot.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="14" y="10" width="36" height="24" rx="5" class="fill-[#111113]" />
            <rect x="18" y="13" width="28" height="18" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="16" y="34" width="32" height="20" rx="5" class="fill-[#111113]" />
            <path d="M21 42h4M23 40v4" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="28" cy="47" r="1.8" />
            <circle cx="42" cy="40" r="1.2" class="fill-current" />
            <circle cx="45" cy="43" r="1.2" class="fill-current" />
            <circle cx="42" cy="46" r="1.2" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'go-armor', name: '3750mAh Vita Battery + Custom 3D Rear Shell', category: 'Power', price: 65, addDays: 2, detail: 'Power Armor extended rear shell housing a 3750mAh PS Vita battery' },
      { id: 'go-m2', name: 'Internal M2-to-MicroSD Ribbon Adapter', category: 'Storage', price: 30, addDays: 1, detail: 'Internal flex adapter supporting up to 128GB MicroSD + ARK-4 CFW' },
      { id: 'go-usbc', name: 'USB-C Charging & Data Port Conversion', category: 'Power', price: 45, addDays: 1, detail: 'Replaces proprietary multi-pin bottom connector with USB-C' }
    ]
  },
  {
    id: 'vita',
    family: 'PlayStation',
    name: 'PlayStation Vita (PCH-1000 / 2000)',
    code: 'PCH-1000/2000 • 2011',
    basePrice: 160,
    baseDays: 3,
    description: '5" 960×544 qHD screen (OLED on 1000, IPS LCD on 2000), dual analog sticks, rear touchpad, and proprietary memory card slot.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="17" width="52" height="30" rx="13" class="fill-[#111113]" />
            <rect x="18" y="20" width="28" height="20" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M11 25h4M13 23v4" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="13" cy="34" r="2.2" />
            <circle cx="51" cy="34" r="2.2" />
            <circle cx="51" cy="24" r="1.2" class="fill-current" />
            <circle cx="54" cy="27" r="1.2" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'vita-usbc', name: 'USB-C Charging & Data Port Conversion', category: 'Power', price: 45, addDays: 1, detail: 'Replaces proprietary PCH-1000 port or Micro-USB 2000 port with USB-C' },
      { id: 'vita-sd2v', name: 'SD2Vita Storage Expansion + HENkaku CFW', category: 'Storage', price: 25, addDays: 0, detail: 'HENkaku Enso 3.65 permanent CFW + SD2Vita gamecard MicroSD setup' },
      { id: 'vita-psvsd', name: 'Internal PSVSD 3G-Modem MicroSD Adapter', category: 'Storage', price: 50, addDays: 1, detail: 'Internal MicroSD board for PCH-1100 3G models keeping game slot free' },
      { id: 'vita-bat', name: '4000mAh Note 9 Li-Po Battery Mod', category: 'Power', price: 50, addDays: 1, detail: 'Internal 4000mAh Galaxy Note 9 cell upgrade for PCH-1000/1100' }
    ]
  },

  // ===================== SEGA FAMILY (2) =====================
  {
    id: 'gg',
    family: 'Sega',
    name: 'Sega Game Gear (HGG-3210)',
    code: 'HGG-3210 • 1990',
    basePrice: 95,
    baseDays: 3,
    description: 'Backlit 3.2" color TFT-LCD handheld with Master System-derived 8-bit architecture, 6× AA battery bays, and stereo headphone jack.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="15" width="52" height="34" rx="9" class="fill-[#111113]" />
            <rect x="20" y="20" width="24" height="20" rx="2.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M11 30h5M13.5 27.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="51" cy="28" r="2" class="fill-current" />
            <circle cx="48" cy="33" r="2" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'gg-ips', name: 'BennVenn GGHD / Hispeedido IPS + HDMI Out', category: 'Display', price: 115, addDays: 2, detail: 'High-contrast modern IPS panel with optional mini-HDMI TV output' },
      { id: 'gg-usbc', name: 'USB-C Li-Po Power & CleanJuice Board', category: 'Power', price: 50, addDays: 1, detail: 'Dual-cell Li-Po USB-C power board eliminating 6× AA batteries' },
      { id: 'gg-recap', name: 'Full Capacitor Recapping & Stereo Audio Amp', category: 'Audio & Power', price: 50, addDays: 1, detail: '100% ceramic/polymer recap on main, power & stereo sound boards' },
      { id: 'gg-shell', name: 'Aftermarket Shell & Glass Screen Lens', category: 'Chassis', price: 35, addDays: 0, detail: 'Fresh RetroSix/aftermarket housing, buttons & scratch-proof glass lens' }
    ]
  },
  {
    id: 'nomad',
    family: 'Sega',
    name: 'Sega Nomad (MK-6100)',
    code: 'MK-6100 • 1995',
    basePrice: 350,
    baseDays: 3,
    description: 'Portable Sega Genesis running full-size Genesis cartridges with a 3.25" backlit LCD, 6-button face layout, and Player 2 controller port.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="6" y="14" width="52" height="36" rx="7" class="fill-[#111113]" />
            <rect x="20" y="19" width="24" height="20" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M11 30h5M13.5 27.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="48" cy="27" r="1.4" class="fill-current" />
            <circle cx="51.5" cy="26" r="1.4" class="fill-current" />
            <circle cx="55" cy="25" r="1.4" class="fill-current" />
            <circle cx="47" cy="32" r="1.6" class="fill-current" />
            <circle cx="50.5" cy="31" r="1.6" class="fill-current" />
            <circle cx="54" cy="30" r="1.6" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'nom-ips', name: 'Hispeedido High-Resolution IPS LCD Kit', category: 'Display', price: 85, addDays: 2, detail: '3.5" high-brightness IPS display replacing blurry 1995 passive LCD' },
      { id: 'nom-3bp', name: 'Triple Bypass Video + Balanced Sega CD Audio', category: 'Audio & Video', price: 65, addDays: 2, detail: 'Jailbar-free RGB video output & crystal-clear Sega CD/EverDrive audio' },
      { id: 'nom-reg', name: 'Region-Free Switchless BIOS Mod', category: 'Firmware', price: 35, addDays: 1, detail: 'Plays US Genesis, Japanese Mega Drive & PAL carts via Mode button' },
      { id: 'nom-usbc', name: 'USB-C Rechargeable Battery Pack Mod', category: 'Power', price: 50, addDays: 1, detail: 'Internal/clip-on high-current USB-C Li-Po pack replacing 6× AA pack' }
    ]
  },

  // ===================== ATARI & SNK FAMILY (2) =====================
  {
    id: 'lynx',
    family: 'Atari & SNK',
    name: 'Atari Lynx (PAG-0201 / PAG-0401)',
    code: 'PAG-0201 / PAG-0401 • 1989',
    basePrice: 180,
    baseDays: 3,
    description: '16-bit hardware-scaling color handheld with ambidextrous flip-screen D-pad/A/B layout, ComLynx multiplayer, and 6× AA battery bay.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="5" y="18" width="54" height="28" rx="6" class="fill-[#111113]" />
            <rect x="20" y="21" width="24" height="22" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M10 32h5M12.5 29.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="50" cy="27" r="1.8" class="fill-current" />
            <circle cx="53" cy="24" r="1.8" class="fill-current" />
            <circle cx="50" cy="37" r="1.8" class="fill-current" />
            <circle cx="53" cy="40" r="1.8" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'lynx-ips', name: 'RetroSix CleanScreen IPS Display Kit', category: 'Display', price: 90, addDays: 1, detail: 'Drop-in high-resolution backlit IPS screen with VGA-ready output' },
      { id: 'lynx-pwr', name: 'MOSFET Power Circuit & Capacitor Rebuild', category: 'Power', price: 45, addDays: 1, detail: 'Replaces failure-prone Zener/MOSFET 5V regulator + full recap' },
      { id: 'lynx-sd', name: 'ElCheapoSD MicroSD Flash Cartridge', category: 'Storage', price: 45, addDays: 0, detail: 'Full Atari Lynx library & homebrew loader via MicroSD card' }
    ]
  },
  {
    id: 'ngpc',
    family: 'Atari & SNK',
    name: 'Neo Geo Pocket Color (NEOP-A1)',
    code: 'NEOP-A1 • 1999',
    basePrice: 155,
    baseDays: 2,
    description: '16-bit handheld with tactile 8-way micro-switch thumbstick, reflective 160×152 color TFT LCD, and CR2032 clock backup battery.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="8" y="17" width="48" height="30" rx="8" class="fill-[#111113]" />
            <rect x="20" y="20" width="24" height="22" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <circle cx="14" cy="31" r="3.5" />
            <circle cx="14" cy="31" r="1.3" class="fill-current" />
            <circle cx="50" cy="33" r="2" class="fill-current" />
            <circle cx="53.5" cy="29" r="2" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'ngpc-ips', name: 'OSD Backlit IPS Drop-In Screen Kit', category: 'Display', price: 65, addDays: 1, detail: 'Full-size laminated IPS display with touch OSD & pixel scanline modes' },
      { id: 'ngpc-sd', name: 'NeoPocket GameDrive MicroSD Flash Cart', category: 'Storage', price: 120, addDays: 0, detail: 'Multi-game MicroSD flash cartridge with instant game flashing' },
      { id: 'ngpc-usbc', name: 'USB-C Li-Po Rechargeable Battery Mod', category: 'Power', price: 40, addDays: 1, detail: 'Drop-in USB-C rechargeable cell replacing 2× AA batteries' }
    ]
  },

  // ===================== BANDAI & NICHE FAMILY (3) =====================
  {
    id: 'wsc',
    family: 'Bandai & Niche',
    name: 'Bandai WonderSwan / Color (SW-001 / WSC-001)',
    code: 'SW-001 / WSC-001 • 1999',
    basePrice: 115,
    baseDays: 2,
    description: '16-bit horizontal/vertical tate-mode handheld with dual X/Y button clusters, reflective FSTN/TFT LCD, and single 1× AA power.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="7" y="18" width="50" height="28" rx="6" class="fill-[#111113]" />
            <rect x="21" y="21" width="22" height="19" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <circle cx="13" cy="26" r="1.3" class="fill-current" />
            <circle cx="16" cy="29" r="1.3" class="fill-current" />
            <circle cx="13" cy="32" r="1.3" class="fill-current" />
            <circle cx="10" cy="29" r="1.3" class="fill-current" />
            <circle cx="51" cy="28" r="1.8" class="fill-current" />
            <circle cx="48" cy="32" r="1.8" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'wsc-ips', name: 'Hispeedido Backlit IPS Screen Conversion', category: 'Display', price: 65, addDays: 1, detail: 'High-contrast backlit IPS panel with touch brightness & color palette' },
      { id: 'wsc-flash', name: 'nileswan Open-Source MicroSD Flash Cart', category: 'Storage', price: 99, addDays: 0, detail: 'Modern FPGA MicroSD flash cart with RTC & save management' },
      { id: 'wsc-hdmi', name: 'HDMI TV Consolizer + SNES Controller Port', category: 'Video Out', price: 115, addDays: 2, detail: '720p digital HDMI output kit with external controller support' }
    ]
  },
  {
    id: 'poke',
    family: 'Bandai & Niche',
    name: 'Pokémon Mini (MIN-001)',
    code: 'MIN-001 • 2001',
    basePrice: 155,
    baseDays: 2,
    description: 'Ultra-compact 8-bit cartridge handheld with 96×64 monochrome LCD, internal shock sensor, rumble motor, IR link, and 1× AAA battery.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="20" y="11" width="24" height="42" rx="5" class="fill-[#111113]" />
            <rect x="23" y="16" width="18" height="14" rx="2" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <path d="M24 38h4M26 36v4" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="39" cy="36" r="1.6" class="fill-current" />
            <circle cx="36" cy="39" r="1.6" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'poke-flash', name: 'PM2040 RP2040 Multi-ROM Flash Cartridge', category: 'Storage', price: 45, addDays: 0, detail: 'USB-C programmable flash cartridge holding complete ROM & homebrew library' },
      { id: 'poke-led', name: '2-LED Backlight & Polarization Film Mod', category: 'Display', price: 30, addDays: 1, detail: '2-LED backlight kit with fresh polarization film for night play' }
    ]
  },
  {
    id: 'watara',
    family: 'Bandai & Niche',
    name: 'Watara Supervision (SV-100)',
    code: 'SV-100 • 1992',
    basePrice: 75,
    baseDays: 2,
    description: '4-shade 160×160 monochrome dot-matrix handheld with 2-position tilt-hinge screen, built-in kickstand, and 4× AA battery bay.',
    svg: `<svg viewBox="0 0 64 64" class="w-11 h-11" fill="none" stroke="currentColor" stroke-width="1.8">
            <rect x="16" y="7" width="32" height="23" rx="3" class="fill-[#111113]" />
            <rect x="20" y="10" width="24" height="17" rx="1.5" class="stroke-emerald-500/80 fill-emerald-500/10" />
            <rect x="17" y="30" width="30" height="2.5" rx="1" />
            <rect x="16" y="32.5" width="32" height="24.5" rx="3" class="fill-[#111113]" />
            <path d="M21 43h5M23.5 40.5v5" stroke-width="2" stroke-linecap="round" />
            <circle cx="42" cy="42" r="2" class="fill-current" />
            <circle cx="38" cy="45" r="2" class="fill-current" />
          </svg>`,
    mods: [
      { id: 'wat-flash', name: 'SuperPico RP2040 Flash Cart', category: 'Storage', price: 40, addDays: 0, detail: 'MicroUSB RP2040 flash cartridge accepting single-ROM .uf2 images' }
    ]
  }
];

const INITIAL_SEED_TICKETS = [
  {
    id: 'MOD-101',
    customerName: 'Alex Rivera',
    contact: 'alex.rivera@example.com',
    consoleId: 'gba',
    consoleName: 'Game Boy Advance (AGB-001)',
    basePrice: 90,
    mods: [
      { id: 'gba-ips', name: 'Laminated Backlit IPS Display', price: 60, addDays: 1 },
      { id: 'gba-usbc', name: 'USB-C Li-Po Battery Mod', price: 40, addDays: 1 },
      { id: 'gba-amp', name: 'Helder FlexAmp Audio & Speaker', price: 25, addDays: 1 }
    ],
    totalPrice: 215,
    turnaroundDays: 5,
    status: 'Soldering & Assembly',
    techNote: 'Laminated V5 IPS panel centered; Helder FlexAmp soldered cleanly with zero hiss on power rails.',
    techNotesHistory: [
      { note: 'Build ticket received. Studio AGB-001 motherboard queued for ultrasonic wash.', stage: 'Parts Sourcing', timestamp: '2025-05-10T09:00:00.000Z' },
      { note: '2 hours after order: OEM board cleaned and Laminated V5 IPS + Helder FlexAmp parts allocated.', stage: 'Parts Sourcing', timestamp: '2025-05-10T11:05:00.000Z' },
      { note: 'Laminated V5 IPS panel centered; Helder FlexAmp soldered cleanly with zero hiss on power rails.', stage: 'Soldering & Assembly', timestamp: '2025-05-10T16:30:00.000Z' }
    ],
    createdAt: '2025-05-10'
  },
  {
    id: 'MOD-102',
    customerName: 'Marcus Vance',
    contact: 'marcus.vance@example.com',
    consoleId: 'gg',
    consoleName: 'Sega Game Gear (HGG-3210)',
    basePrice: 95,
    mods: [
      { id: 'gg-ips', name: 'BennVenn GGHD / Hispeedido IPS + HDMI Out', price: 95, addDays: 2 },
      { id: 'gg-recap', name: 'Full Capacitor Recapping & Stereo Audio Amp', price: 45, addDays: 1 }
    ],
    totalPrice: 235,
    turnaroundDays: 6,
    status: 'Ready for Pickup',
    techNote: '100% ceramic capacitor recap completed; BennVenn IPS & mini-HDMI output passed 4-hour soak test.',
    techNotesHistory: [
      { note: 'Build ticket received. Studio Game Gear board inspected for capacitor leakage.', stage: 'Parts Sourcing', timestamp: '2025-05-08T10:00:00.000Z' },
      { note: '100% ceramic capacitor recap and stereo audio amp soldered cleanly.', stage: 'Soldering & Assembly', timestamp: '2025-05-08T14:20:00.000Z' },
      { note: '100% ceramic capacitor recap completed; BennVenn IPS & mini-HDMI output passed 4-hour soak test.', stage: 'Ready for Pickup', timestamp: '2025-05-09T11:00:00.000Z' }
    ],
    createdAt: '2025-05-08'
  }
];

function getActivePortalSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) || safeStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function getCleanSessionDisplayName(session) {
  if (!session || !session.displayName) return '';
  return String(session.displayName).replace(/\s*\(.*?\)\s*$/, '').trim();
}

function doesTicketBelongToUser(ticket, session) {
  if (!session || session.role === 'admin') return true;

  const sessionEmail = String(session.username || '').trim().toLowerCase();
  const sessionName = getCleanSessionDisplayName(session).toLowerCase();

  const ticketOwner = String(ticket.ownerUsername || '').trim().toLowerCase();
  const ticketContact = String(ticket.contact || '').trim().toLowerCase();
  const ticketCustomer = String(ticket.customerName || '').trim().toLowerCase();

  if (ticketOwner && sessionEmail && ticketOwner === sessionEmail) return true;
  if (ticketContact && sessionEmail && ticketContact === sessionEmail) return true;
  if (ticketCustomer && sessionName && ticketCustomer === sessionName) return true;

  return false;
}

function getTicketNoteHistory(ticket) {
  if (!ticket) return [];
  if (Array.isArray(ticket.techNotesHistory) && ticket.techNotesHistory.length > 0) {
    return ticket.techNotesHistory;
  }
  if (ticket.techNote) {
    const fallbackTs = ticket.createdAt ? `${ticket.createdAt}T09:00:00.000Z` : new Date().toISOString();
    return [{ note: ticket.techNote, stage: ticket.status || 'Parts Sourcing', timestamp: fallbackTs }];
  }
  return [];
}

function formatShopeeNoteTime(entry, prevEntry, index) {
  if (!entry || !entry.timestamp) return index === 0 ? 'Logged at order' : 'Updated';
  const dt = new Date(entry.timestamp);
  if (Number.isNaN(dt.getTime())) return String(entry.timestamp);
  const formatted = dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
  if (index === 0 || !prevEntry || !prevEntry.timestamp) {
    return `Ordered • ${formatted}`;
  }
  const prevDt = new Date(prevEntry.timestamp);
  const diffMins = Math.max(0, Math.round((dt.getTime() - prevDt.getTime()) / 60000));
  let elapsed = 'moments after';
  if (diffMins >= 1440) {
    const days = Math.round(diffMins / 1440);
    elapsed = `${days} ${days === 1 ? 'day' : 'days'} after`;
  } else if (diffMins >= 60) {
    const hrs = Math.round(diffMins / 60);
    elapsed = `${hrs} ${hrs === 1 ? 'hour' : 'hours'} after`;
  } else if (diffMins >= 1) {
    elapsed = `${diffMins} ${diffMins === 1 ? 'min' : 'mins'} after`;
  }
  return `${elapsed} • ${formatted}`;
}
