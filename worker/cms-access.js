const cmsInvitePath = '/admin/invite';
const cmsInviteTokenPattern = /^[a-f0-9]{64}$/;
const cmsInviteDuration = 7 * 24 * 60 * 60 * 1000;

function cmsIdentity(request) {
  const id = request.headers.get('oai-authenticated-user-id');
  const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  return id && email ? { id, email } : null;
}

function cmsSignInPath(returnTo) {
  return '/signin-with-chatgpt?return_to=' + encodeURIComponent(returnTo);
}

async function cmsRole(request, env) {
  const user = cmsIdentity(request);
  if (!user) return null;
  if (env.CMS_SESSION_ROLE === 'admin') return 'admin';
  if (user.email === env.CMS_ADMIN_EMAIL?.trim().toLowerCase()) return 'owner';
  const link = await env.DB.prepare(`
    SELECT id FROM cms_editor_invites
    WHERE accepted_user_id = ? AND revoked_at IS NULL LIMIT 1
  `).bind(user.id).first();
  return link ? 'editor' : null;
}

function cmsCanPublish(role) {
  return role === 'owner' || role === 'admin';
}

function cmsHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

async function cmsInviteHash(token) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return cmsHex(new Uint8Array(hash));
}

async function cmsInsertInvite(env, hash, expiresAt, now) {
  await env.DB.prepare(`
    INSERT INTO cms_editor_invites (id, token_hash, created_at, expires_at)
    VALUES (?, ?, ?, ?) ON CONFLICT(token_hash) DO NOTHING
  `).bind(crypto.randomUUID(), hash, now, expiresAt).run();
}

async function cmsInitialInvite(env, now, presentedHash = null) {
  if (!env.CMS_INITIAL_EDITOR_INVITE) return;
  const { hash, expiresAt } = JSON.parse(env.CMS_INITIAL_EDITOR_INVITE);
  if (!cmsInviteTokenPattern.test(hash) || !expiresAt || expiresAt <= now || (presentedHash && presentedHash !== hash)) return;
  await cmsInsertInvite(env, hash, expiresAt, now);
}

async function cmsClaimInvite(request, env) {
  const user = cmsIdentity(request);
  if (request.method === 'GET') return json({ email: user?.email ?? null });
  if (!user) return json({ message: 'Đăng nhập ChatGPT để nhận lời mời.' }, 401);
  const form = await readJsonBody(request);
  if (typeof form?.token !== 'string' || !cmsInviteTokenPattern.test(form.token)) {
    return json({ message: 'Link mời không hợp lệ.' }, 400);
  }
  const hash = await cmsInviteHash(form.token);
  const now = new Date().toISOString();
  await cmsInitialInvite(env, now, hash);
  const result = await env.DB.prepare(`
    UPDATE cms_editor_invites SET accepted_user_id = ?, accepted_email = ?, accepted_at = ?
    WHERE token_hash = ? AND expires_at > ? AND accepted_user_id IS NULL AND revoked_at IS NULL
  `).bind(user.id, user.email, now, hash, now).run();
  if (result.meta.changes) return json({ ok: true });
  const accepted = await env.DB.prepare(`
    SELECT id FROM cms_editor_invites WHERE token_hash = ? AND accepted_user_id = ? AND revoked_at IS NULL
  `).bind(hash, user.id).first();
  if (accepted) return json({ ok: true });
  return json({ message: 'Link mời đã hết hạn, đã được dùng hoặc đã bị thu hồi.' }, 410);
}

async function cmsManageInvites(request, env) {
  const now = new Date().toISOString();
  if (request.method === 'GET') {
    await cmsInitialInvite(env, now);
    const { results } = await env.DB.prepare(`
      SELECT id, expires_at, accepted_email, accepted_at, revoked_at FROM cms_editor_invites
      WHERE revoked_at IS NULL AND (accepted_user_id IS NOT NULL OR expires_at > ?)
      ORDER BY created_at DESC, id DESC
    `).bind(now).all();
    return json({ invitations: results });
  }
  const form = await readJsonBody(request);
  if (form?.action === 'create') {
    const token = cmsHex(crypto.getRandomValues(new Uint8Array(32)));
    const expiresAt = new Date(Date.now() + cmsInviteDuration).toISOString();
    await cmsInsertInvite(env, await cmsInviteHash(token), expiresAt, now);
    return json({ link: cmsInvitePath + '#moi=' + token, expiresAt }, 201);
  }
  if (form?.action === 'revoke' && typeof form.id === 'string' && requestIdPattern.test(form.id)) {
    const result = await env.DB.prepare(`
      UPDATE cms_editor_invites SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL
    `).bind(now, form.id).run();
    if (result.meta.changes) return json({ ok: true });
    return json({ message: 'Lời mời đã được thu hồi hoặc không còn tồn tại.' }, 404);
  }
  return json({ message: 'Yêu cầu lời mời không hợp lệ.' }, 400);
}
