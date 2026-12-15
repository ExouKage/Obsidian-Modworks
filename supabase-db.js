// =========================================================
// OBSIDIAN MODWORKS — SUPABASE CLOUD DATABASE ADAPTER
// Supports: Auth + Strict RLS, Realtime Ticket Updates,
// Storage Bench Photo Uploads, and localStorage Fallback.
// =========================================================

(function () {
  let _client = null;
  let _realtimeChannel = null;

  function getClient() {
    if (_client) return _client;
    const cfg = window.OBSIDIAN_SUPABASE_CONFIG || {};
    if (
      cfg.url &&
      cfg.anonKey &&
      window.supabase &&
      typeof window.supabase.createClient === 'function'
    ) {
      _client = window.supabase.createClient(cfg.url.trim(), cfg.anonKey.trim());
      return _client;
    }
    return null;
  }

  function isEnabled() {
    return Boolean(getClient());
  }

  function getTurnstileSiteKey() {
    const cfg = window.OBSIDIAN_SUPABASE_CONFIG || {};
    return String(cfg.turnstileSiteKey || '').trim();
  }

  function mapTicketToRow(t, ownerId) {
    const row = {
      id: String(t.id),
      owner_username: t.ownerUsername || null,
      customer_name: String(t.customerName || ''),
      contact: String(t.contact || ''),
      console_id: String(t.consoleId || ''),
      console_name: String(t.consoleName || ''),
      base_price: Number(t.basePrice || 0),
      mods: Array.isArray(t.mods) ? t.mods : [],
      photos: Array.isArray(t.photos) ? t.photos : [],
      total_price: Number(t.totalPrice || 0),
      turnaround_days: Number(t.turnaroundDays || 1),
      status: String(t.status || 'Parts Sourcing'),
      tech_note: String(t.techNote || ''),
      tech_notes_history: Array.isArray(t.techNotesHistory) ? t.techNotesHistory : [],
      confirmation_token: t.confirmationToken || null,
      confirmed_at: t.confirmedAt || null,
      created_at: t.createdAt || new Date().toISOString().split('T')[0],
      updated_at: new Date().toISOString()
    };
    if (ownerId) row.owner_id = ownerId;
    return row;
  }

  function mapRowToTicket(r) {
    return {
      id: r.id,
      ownerId: r.owner_id || null,
      ownerUsername: r.owner_username || null,
      customerName: r.customer_name,
      contact: r.contact,
      consoleId: r.console_id,
      consoleName: r.console_name,
      basePrice: Number(r.base_price || 0),
      mods: Array.isArray(r.mods) ? r.mods : [],
      photos: Array.isArray(r.photos) ? r.photos : [],
      totalPrice: Number(r.total_price || 0),
      turnaroundDays: Number(r.turnaround_days || 1),
      status: r.status || 'Parts Sourcing',
      techNote: r.tech_note || '',
      techNotesHistory: Array.isArray(r.tech_notes_history) ? r.tech_notes_history : [],
      confirmationToken: r.confirmation_token || null,
      confirmedAt: r.confirmed_at || null,
      createdAt: r.created_at || ''
    };
  }

  // ---------------------------------------------------------
  // AUTHENTICATION (Supabase Auth + portal_users profile)
  // ---------------------------------------------------------
  async function getAuthSession() {
    const client = getClient();
    if (!client) return null;
    const { data } = await client.auth.getSession();
    const authUser = data?.session?.user;
    if (!authUser) return null;

    const { data: profile } = await client
      .from('portal_users')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();

    return {
      id: authUser.id,
      username: profile?.username || authUser.email,
      displayName: profile?.display_name || authUser.user_metadata?.display_name || authUser.email,
      role: profile?.role || 'user',
      isSupabaseAuth: true
    };
  }

  async function signUp(email, password, displayName, captchaToken) {
    const client = getClient();
    if (!client) return { error: 'Supabase not configured' };

    const options = { data: { display_name: displayName }, emailRedirectTo: window.location.href.split('#')[0] };
    if (captchaToken) options.captchaToken = captchaToken;

    const { data, error } = await client.auth.signUp({
      email,
      password,
      options
    });
    if (error) return { error: error.message };

    if (data?.user && data?.session) {
      await client.from('portal_users').upsert({
        id: data.user.id,
        username: email,
        display_name: displayName,
        role: 'user'
      }, { onConflict: 'id' });
    }

    return {
      user: data?.user || null,
      needsEmailConfirmation: Boolean(data?.user && !data?.session)
    };
  }

  async function signIn(email, password, captchaToken) {
    const client = getClient();
    if (!client) return { error: 'Supabase not configured' };

    const payload = { email, password };
    if (captchaToken) payload.options = { captchaToken };

    const { data, error } = await client.auth.signInWithPassword(payload);
    if (error) return { error: error.message };

    const session = await getAuthSession();
    return { session, user: data?.user || null };
  }

  async function signOut() {
    const client = getClient();
    if (!client) return;
    await client.auth.signOut();
  }

  const _emailCooldowns = {};
  const EMAIL_COOLDOWN_MS = 60000;

  function checkEmailCooldown(key) {
    const now = Date.now();
    const last = _emailCooldowns[key] || 0;
    const waitMs = EMAIL_COOLDOWN_MS - (now - last);
    if (waitMs > 0) {
      const secs = Math.ceil(waitMs / 1000);
      return `Please wait ${secs}s before sending another email.`;
    }
    _emailCooldowns[key] = now;
    return null;
  }

  async function resetPassword(email) {
    const client = getClient();
    if (!client) return { error: 'Supabase is not connected yet.' };
    const cd = checkEmailCooldown('reset:' + String(email || '').toLowerCase());
    if (cd) return { error: cd };
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.href.split('#')[0]
    });
    if (error) return { error: error.message };
    return { ok: true };
  }

  async function completePasswordRecovery(newPassword) {
    const client = getClient();
    if (!client) return { error: 'Supabase is not connected yet.' };
    const { data, error } = await client.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };
    return { ok: true, user: data?.user };
  }

  async function resendActivationEmail(email) {
    const client = getClient();
    if (!client) return { error: 'Supabase is not connected yet.' };
    const cd = checkEmailCooldown('signup:' + String(email || '').toLowerCase());
    if (cd) return { error: cd };
    const { error } = await client.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: window.location.href.split('#')[0] }
    });
    if (error) return { error: error.message };
    return { ok: true };
  }

  function onPasswordRecovery(callback) {
    const client = getClient();
    if (!client || typeof callback !== 'function') return;
    client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        callback(session);
      }
    });
  }

  async function updateAccount({ displayName, email, password, oldPassword, captchaToken }) {
    const client = getClient();
    if (!client) return { error: 'Supabase not configured' };

    if (password) {
      if (!oldPassword) {
        return { error: 'Current (old) password is required to set a new password.' };
      }
      const { data: userData, error: userErr } = await client.auth.getUser();
      const currentEmail = userData?.user?.email;
      if (userErr || !currentEmail) {
        return { error: 'Unable to verify your current session. Please sign in again.' };
      }
      const verifyPayload = { email: currentEmail, password: oldPassword };
      if (captchaToken) verifyPayload.options = { captchaToken };
      const { error: verifyErr } = await client.auth.signInWithPassword(verifyPayload);
      if (verifyErr) {
        return { error: 'Current (old) password is incorrect.' };
      }
    }

    const updates = { data: { display_name: displayName } };
    if (email) updates.email = email;
    if (password) updates.password = password;

    const { data, error } = await client.auth.updateUser(updates);
    if (error) return { error: error.message };

    if (data?.user?.id) {
      await client.from('portal_users').update({
        username: email || data.user.email,
        display_name: displayName
      }).eq('id', data.user.id);
    }
    return { ok: true, user: data?.user };
  }

  async function deleteAccount() {
    const client = getClient();
    if (!client) return { error: 'Supabase not configured' };
    const { error } = await client.rpc('delete_own_account');
    if (error) return { error: error.message };
    await client.auth.signOut();
    return { ok: true };
  }

  // ---------------------------------------------------------
  // HYDRATION (Catalog, Tickets, Active Auth Session)
  // ---------------------------------------------------------
  async function hydrateFromSupabase() {
    const client = getClient();
    if (!client) return { connected: false };

    try {
      const [famRes, conRes, modRes, tktRes, authSession] = await Promise.all([
        client.from('catalog_families').select('*').order('sort_order', { ascending: true }),
        client.from('consoles').select('*').order('sort_order', { ascending: true }),
        client.from('console_mods').select('*').order('sort_order', { ascending: true }),
        client.from('tickets').select('*').order('created_at', { ascending: false }),
        getAuthSession()
      ]);

      if (!conRes.error && Array.isArray(conRes.data) && conRes.data.length > 0) {
        const localSpecsByModId = {};
        try {
          const prevRaw = safeStorage.getItem(CATALOG_STORAGE_KEY);
          if (prevRaw) {
            const prevParsed = JSON.parse(prevRaw);
            const prevConsoles = Array.isArray(prevParsed?.consoles)
              ? prevParsed.consoles
              : (Array.isArray(prevParsed?.catalog) ? prevParsed.catalog : []);
            prevConsoles.forEach(pc => {
              (pc.mods || []).forEach(pm => {
                if (pm && pm.id && Array.isArray(pm.specs) && pm.specs.length > 0) {
                  localSpecsByModId[pm.id] = pm.specs.slice();
                }
              });
            });
          }
        } catch (e) {}

        const modsByConsole = {};
        if (!modRes.error && Array.isArray(modRes.data)) {
          modRes.data.forEach(m => {
            if (!modsByConsole[m.console_id]) modsByConsole[m.console_id] = [];
            const modObj = {
              id: m.id,
              name: m.name,
              category: m.category || 'Unassigned',
              price: Number(m.price || 0),
              addDays: Number(m.add_days || 0),
              detail: m.detail || ''
            };
            if (Array.isArray(m.specs) && m.specs.length > 0) {
              modObj.specs = m.specs.slice();
            } else if (localSpecsByModId[m.id]) {
              modObj.specs = localSpecsByModId[m.id];
            }
            modsByConsole[m.console_id].push(modObj);
          });
        }

        const families = (!famRes.error && Array.isArray(famRes.data) && famRes.data.length > 0)
          ? famRes.data.map(f => f.name)
          : DEFAULT_CONSOLE_FAMILIES.slice();

        const catalog = conRes.data.map(c => ({
          id: c.id,
          family: c.family || DEFAULT_FILTER,
          name: c.name,
          code: c.code || '',
          basePrice: Number(c.base_price || 0),
          baseDays: Number(c.base_days || 1),
          description: c.description || '',
          svg: c.svg || '',
          mods: modsByConsole[c.id] || []
        }));

        safeStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify({ families, consoles: catalog }));
      }

      if (!tktRes.error && Array.isArray(tktRes.data)) {
        const mappedTickets = tktRes.data.map(mapRowToTicket);
        safeStorage.setItem(STORAGE_KEY, JSON.stringify(mappedTickets));
        safeStorage.setItem(INIT_FLAG_KEY, 'true');
      }

      return { connected: true, authSession };
    } catch (err) {
      console.warn('[ObsidianDB] Supabase hydration error, using localStorage fallback:', err);
      return { connected: false, error: err };
    }
  }

  // ---------------------------------------------------------
  // TICKETS, STORAGE PHOTOS & REALTIME SUBSCRIPTION
  // ---------------------------------------------------------
  async function trackTicket(ticketId, contactEmail) {
    const client = getClient();
    if (!client) return null;
    const { data, error } = await client.rpc('track_ticket', {
      p_id: String(ticketId || '').trim(),
      p_contact: contactEmail ? String(contactEmail).trim() : null
    });
    if (error || !Array.isArray(data) || data.length === 0) return null;
    return mapRowToTicket(data[0]);
  }

  async function updateTicketMods(ticket, contactEmail) {
    const client = getClient();
    if (!client || !ticket) return { error: 'Supabase is not connected yet.' };
    const { data, error } = await client.rpc('update_ticket_mods', {
      p_id: String(ticket.id || '').trim(),
      p_contact: contactEmail ? String(contactEmail).trim() : (ticket.contact || null),
      p_mods: Array.isArray(ticket.mods) ? ticket.mods : [],
      p_total_price: Number(ticket.totalPrice || 0),
      p_turnaround_days: Number(ticket.turnaroundDays || 1),
      p_tech_note: String(ticket.techNote || ''),
      p_tech_notes_history: Array.isArray(ticket.techNotesHistory) ? ticket.techNotesHistory : []
    });
    if (error) return { error: error.message };
    if (Array.isArray(data) && data.length > 0) {
      return { ok: true, ticket: mapRowToTicket(data[0]) };
    }
    return { ok: true, ticket };
  }

  async function upsertTicket(ticket, turnstileToken) {
    const client = getClient();
    if (!client || !ticket) return { error: 'Supabase is not connected yet.' };
    const { data: sess } = await client.auth.getSession();
    const ownerId = sess?.session?.user?.id || ticket.ownerId || null;
    const row = mapTicketToRow(ticket, ownerId);

    if (getTurnstileSiteKey() && turnstileToken) {
      const { error } = await client.functions.invoke('verify-turnstile-ticket', {
        body: { ticket: row, turnstileToken }
      });
      if (error) {
        console.warn('[ObsidianDB] Turnstile Edge Function error:', error.message);
        return { error: error.message };
      }
      return { ok: true };
    }

    const { error } = await client.from('tickets').upsert(row, { onConflict: 'id' });
    if (error) {
      console.warn('[ObsidianDB] upsertTicket error:', error.message);
      return { error: error.message };
    }
    return { ok: true };
  }

  async function syncAllTickets(tickets) {
    const client = getClient();
    if (!client || !Array.isArray(tickets) || tickets.length === 0) return;
    const rows = tickets.map(t => mapTicketToRow(t, t.ownerId || null));
    const { error } = await client.from('tickets').upsert(rows, { onConflict: 'id' });
    if (error) console.warn('[ObsidianDB] syncAllTickets error:', error.message);
  }

  async function deleteTicket(ticketId) {
    const client = getClient();
    if (!client || !ticketId) return;
    const { error } = await client.from('tickets').delete().eq('id', ticketId);
    if (error) console.warn('[ObsidianDB] deleteTicket error:', error.message);
  }

  async function clearAllTickets() {
    const client = getClient();
    if (!client) return;
    const { error } = await client.from('tickets').delete().neq('id', '');
    if (error) console.warn('[ObsidianDB] clearAllTickets error:', error.message);
  }

  async function resendOrderConfirmation(ticket) {
    const client = getClient();
    if (!client || !ticket) return { error: 'Supabase is not connected yet.' };
    const cd = checkEmailCooldown('order:' + String(ticket.id || ''));
    if (cd) return { error: cd };
    const { error } = await client.functions.invoke('notify-ticket', {
      body: { type: 'INSERT', record: mapTicketToRow(ticket) }
    });
    if (error) return { error: error.message };
    return { ok: true };
  }

  function compressImageToDataUrl(file, maxWidth = 960) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.onerror = () => resolve(reader.result);
        img.src = reader.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function uploadTicketPhoto(ticketId, file) {
    const client = getClient();
    const safeName = String(file.name || 'bench-photo.jpg').replace(/[^a-zA-Z0-9._-]/g, '_');

    if (!client) {
      const dataUrl = await compressImageToDataUrl(file);
      return {
        url: dataUrl,
        name: safeName,
        uploadedAt: new Date().toISOString().split('T')[0]
      };
    }

    const path = `${ticketId}/${Date.now()}_${safeName}`;
    const { error } = await client.storage.from('build-photos').upload(path, file, {
      cacheControl: '3600',
      upsert: false
    });

    if (error) {
      console.warn('[ObsidianDB] Storage upload failed, falling back to compressed inline preview:', error.message);
      const dataUrl = await compressImageToDataUrl(file);
      return { url: dataUrl, name: safeName, uploadedAt: new Date().toISOString().split('T')[0] };
    }

    const { data: pub } = client.storage.from('build-photos').getPublicUrl(path);
    return {
      url: pub.publicUrl,
      path,
      name: safeName,
      uploadedAt: new Date().toISOString().split('T')[0]
    };
  }

  function subscribeToTickets(onTicketEvent) {
    const client = getClient();
    if (!client || typeof onTicketEvent !== 'function') return null;

    if (_realtimeChannel) {
      client.removeChannel(_realtimeChannel);
    }

    _realtimeChannel = client
      .channel('obsidian-tickets-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tickets' },
        (payload) => {
          onTicketEvent({
            eventType: payload.eventType,
            ticket: payload.new ? mapRowToTicket(payload.new) : null,
            oldTicket: payload.old ? mapRowToTicket(payload.old) : null
          });
        }
      )
      .subscribe();

    return _realtimeChannel;
  }

  async function syncCatalog(families, catalog) {
    const client = getClient();
    if (!client) return;
    try {
      const famRows = (families || []).map((name, i) => ({ name, sort_order: i + 1 }));
      await client.from('catalog_families').delete().neq('name', '__never__');
      if (famRows.length > 0) await client.from('catalog_families').insert(famRows);

      const consoleRows = (catalog || []).map((c, idx) => ({
        id: c.id,
        family: c.family || DEFAULT_FILTER,
        name: c.name,
        code: c.code || '',
        base_price: Number(c.basePrice || 0),
        base_days: Number(c.baseDays || 1),
        description: c.description || '',
        svg: c.svg || '',
        sort_order: idx + 1
      }));

      const modRows = [];
      (catalog || []).forEach(c => {
        (c.mods || []).forEach((m, mIdx) => {
          modRows.push({
            id: m.id,
            console_id: c.id,
            name: m.name,
            category: m.category || 'Unassigned',
            price: Number(m.price || 0),
            add_days: Number(m.addDays || 0),
            detail: m.detail || '',
            sort_order: mIdx + 1
          });
        });
      });

      await client.from('console_mods').delete().neq('id', '__never__');
      await client.from('consoles').delete().neq('id', '__never__');
      if (consoleRows.length > 0) await client.from('consoles').insert(consoleRows);
      if (modRows.length > 0) await client.from('console_mods').insert(modRows);
    } catch (err) {
      console.warn('[ObsidianDB] syncCatalog error:', err);
    }
  }

  window.ObsidianDB = {
    isEnabled,
    getTurnstileSiteKey,
    getAuthSession,
    signUp,
    signIn,
    signOut,
    resetPassword,
    completePasswordRecovery,
    resendActivationEmail,
    onPasswordRecovery,
    updateAccount,
    deleteAccount,
    upsertUser: async () => ({ skipped: true }),
    deleteUser: async () => ({ skipped: true }),
    hydrateFromSupabase,
    trackTicket,
    updateTicketMods,
    upsertTicket,
    syncAllTickets,
    deleteTicket,
    clearAllTickets,
    resendOrderConfirmation,
    uploadTicketPhoto,
    subscribeToTickets,
    syncCatalog
  };
})();
