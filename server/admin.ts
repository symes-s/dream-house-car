/**
 * /admin: the grown-ups' pages: player passes (decision 0009) and the inbox (decision 0027, admin-inbox.ts). Plain server-made HTML with forms, no scripts
 * (the CSP blocks inline scripts). Needs ADMIN_PASSWORD (12+ chars) in production; open, no login, in dev.
 *
 * Server-only: `.ts` import extensions and erasable TypeScript only.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import crypto from 'node:crypto';
import { hmacHex, same, makeLimiter, showCode, type Passes, type Pass } from './passes.ts';
import { cardsPdf } from './pdf.ts';
import { ago, baseUrlOf, esc, qrSvg, readForm, redirect, respond, sameOrigin, shell, slug } from './admin-html.ts';
import { createInbox } from './admin-inbox.ts';
import { HOME, inHouse } from './house.ts';
import type { Families } from './admin-families.ts';

const COOKIE = 'dh_admin';
const ID = '([a-f0-9]{16}|family)';

const masked = (code: string) => `${showCode(code).slice(0, 4)}-••••-••••`;

export function createAdmin(opts: { passes: Passes; secret: string; password?: string; dev?: boolean; publicUrl?: string; /** where drawings and old Studio notes are, for the inbox */ drawings?: () => string; notes?: () => string; families?: Families }) {
  const { passes, secret, dev = false } = opts;
  const password = opts.password ?? '';
  const enabled = dev || password.length >= 12;
  const token = hmacHex(secret, `admin:${password}`);
  const inbox = createInbox({ drawings: opts.drawings, notes: opts.notes, families: opts.families });
  const families = opts.families;
  /** Which house's inbox is open (cookie dh_look). The first house, unless they opened another from the Families tab. */
  const looking = (req: IncomingMessage) => {
    const id = /(?:^|;\s*)dh_look=([a-f0-9]{12})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
    return id && families?.has(id) ? id : HOME;
  };
  const limiter = makeLimiter(5, 10 * 60_000);
  const cookieFlags = (dev ? '' : ' Secure;') + ' HttpOnly; SameSite=Strict; Path=/admin';

  const authed = (req: IncomingMessage) => {
    if (dev) return true;
    const m = /(?:^|;\s*)dh_admin=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '');
    return !!m && same(m[1], token);
  };

  const baseUrl = baseUrlOf(opts.publicUrl, dev);
  const joinUrl = (req: IncomingMessage, p: Pass) => `${baseUrl(req)}/join?code=${encodeURIComponent(p.code)}`;

  const notFound = (res: ServerResponse) => respond(res, 404, shell('Not found', '<h1>Not found</h1>'));

  function loginPage(res: ServerResponse, status = 200, msg = '') {
    respond(res, status, shell('Admin sign-in', `<h1>Dream House Car: grown-ups</h1><div class="panel">${msg ? `<p class="bad">${esc(msg)}</p>` : ''}
<form method="post" action="/admin/login"><p><label>Admin password<br><input type="password" name="password" autocomplete="current-password" required></label></p>
<button class="primary" type="submit">Sign in</button></form></div>`));
  }

  function listPage(req: IncomingMessage, res: ServerResponse) {
    const rows = passes.list().map((p) => `<tr><td><a href="/admin/pass/${p.id}"><b>${esc(p.name)}</b></a>${p.house && families ? `<br><span class="muted">${esc(families.name(p.house))}</span>` : ''}</td>
<td class="mono">${esc(masked(p.code))} <a href="/admin/pass/${p.id}">show</a></td><td>${esc(ago(p.created))}</td><td>${esc(ago(p.lastUsed))}</td>
<td class="${p.paused ? 'bad' : 'ok'}">${p.paused ? 'Paused' : 'Active'}</td></tr>`).join('');
    respond(res, 200, shell('Players', `${inbox.nav('players')}<h1>Players and cards</h1>
<div class="panel"><table><thead><tr><th>Name</th><th>Code</th><th>Created</th><th>Last used</th><th>Status</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="muted">No players yet.</td></tr>'}</tbody></table></div>
<h2>Add a player</h2><div class="panel"><form method="post" action="/admin/add"><label>Name <input type="text" name="name" maxlength="24" autocomplete="off" required></label>
<button class="primary" type="submit">Add player</button></form></div>
<p><a class="btn" href="/admin/cards.pdf">Download all cards (PDF)</a></p>
${dev ? '' : '<form method="post" action="/admin/logout"><button type="submit">Sign out</button></form>'}`));
  }

  function detailPage(req: IncomingMessage, res: ServerResponse, p: Pass) {
    const url = joinUrl(req, p);
    const id = p.id;
    respond(res, 200, shell(p.name, `<p><a href="/admin">&larr; All players</a></p><h1>${esc(p.name)} <span class="${p.paused ? 'bad' : 'ok'}">${p.paused ? '(paused)' : ''}</span></h1>
<div class="panel"><p>${qrSvg(url)}</p><p class="code">${esc(showCode(p.code))}</p><p class="mono">${esc(url)}</p>
<p><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">Sign this browser in as ${esc(p.name)}</a> <span class="muted">(for testing on a computer; opens the game in a new tab)</span></p>
<p class="muted">Created ${esc(ago(p.created))}. Last used ${esc(ago(p.lastUsed))}.</p>
<a class="btn primary" href="/admin/pass/${id}/card.pdf">Download card (PDF)</a></div>
<h2>Pause or resume</h2><div class="panel"><form method="post" action="/admin/pass/${id}/${p.paused ? 'resume' : 'pause'}">
<p>${p.paused ? 'This card is resting. Resume to let them in again.' : 'Pausing signs this player out of every device, right away.'}</p>
<button type="submit">${p.paused ? 'Resume' : 'Pause'}</button></form></div>
<h2>New code</h2><div class="panel warn"><form method="post" action="/admin/pass/${id}/newcode">
<p>Makes a new code and QR card. <b>This signs ${esc(p.name)} out of every device</b>; the old card stops working.</p>
<label class="chk"><input type="checkbox" name="sure" value="yes"> Yes, sign them out</label><br><button type="submit">New code</button></form></div>
<h2>Rename</h2><div class="panel"><form method="post" action="/admin/pass/${id}/rename"><label>Name <input type="text" name="name" maxlength="24" value="${esc(p.name)}" autocomplete="off" required></label>
<button type="submit">Rename</button></form></div>
<h2>Delete</h2><div class="panel warn"><form method="post" action="/admin/pass/${id}/delete"><p>Removes this player's card for good and signs them out.</p>
<label class="chk"><input type="checkbox" name="sure" value="yes"> Yes, delete ${esc(p.name)}</label><br><button class="danger" type="submit">Delete</button></form></div>`));
  }

  async function handle(req: IncomingMessage, res: ServerResponse, url: URL) {
    if (!enabled) return notFound(res);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    const method = req.method ?? 'GET';
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'same-origin'); // so our own forms post with a real Origin header

    if (method === 'POST') {
      if (!sameOrigin(req)) return respond(res, 403, shell('Blocked', '<h1>Blocked</h1><p>That form did not come from this site.</p>'));
      const form = await readForm(req);
      if (!form) return respond(res, 400, shell('Bad request', '<h1>Bad request</h1>'));

      if (p === '/admin/login') {
        if (dev) return redirect(res, '/admin');
        if (limiter.tooMany(req)) return loginPage(res, 429, 'Too many tries. Wait ten minutes.');
        const given = crypto.createHash('sha256').update(form.get('password') ?? '').digest('hex');
        if (!same(given, crypto.createHash('sha256').update(password).digest('hex'))) return loginPage(res, 403, 'That password did not work.');
        limiter.clear(req);
        return redirect(res, '/admin', { 'Set-Cookie': `${COOKIE}=${token}; Max-Age=604800;${cookieFlags}` });
      }
      if (!authed(req)) return respond(res, 403, shell('Sign in first', '<h1>Sign in first</h1><p><a href="/admin/login">Sign in</a></p>'));
      if (p === '/admin/logout') return redirect(res, '/admin/login', { 'Set-Cookie': `${COOKIE}=; Max-Age=0;${cookieFlags}` });
      if (p.startsWith('/admin/requests')) return inHouse(looking(req), () => inbox.post(res, p, form));
      if (families && p.startsWith('/admin/families')) return families.post(req, res, p, form, inbox.nav('families'));
      if (p === '/admin/add') {
        const made = passes.create(form.get('name') ?? '');
        return redirect(res, made ? `/admin/pass/${made.id}` : '/admin');
      }
      const m = new RegExp(`^/admin/pass/${ID}/(rename|newcode|pause|resume|delete)$`).exec(p);
      if (!m) return notFound(res);
      const [, id, action] = m;
      if (!passes.get(id)) return notFound(res);
      const sure = form.get('sure') === 'yes';
      if (action === 'rename') passes.rename(id, form.get('name') ?? '');
      else if (action === 'pause') passes.setPaused(id, true);
      else if (action === 'resume') passes.setPaused(id, false);
      else if (action === 'newcode') { if (sure) passes.newCode(id); }
      else if (action === 'delete') { if (sure) { passes.remove(id); return redirect(res, '/admin'); } }
      return redirect(res, `/admin/pass/${id}`);
    }

    if (method !== 'GET' && method !== 'HEAD') return respond(res, 405, shell('No', '<h1>Method not allowed</h1>'));
    if (p === '/admin/login') return dev || authed(req) ? redirect(res, '/admin') : loginPage(res);
    if (!authed(req)) return redirect(res, '/admin/login');
    if (p === '/admin') return listPage(req, res);
    if (p.startsWith('/admin/requests')) return inHouse(looking(req), () => inbox.get(res, p));
    if (families && p === '/admin/families') return families.get(res, inbox.nav('families'));
    if (p === '/admin/cards.pdf') {
      const cards = passes.list().filter((x) => !x.paused).map((x) => ({ name: x.name, code: showCode(x.code), url: joinUrl(req, x) }));
      return respond(res, 200, cardsPdf(cards), 'application/pdf', { 'Content-Disposition': 'attachment; filename="dreamhouse-cards.pdf"' });
    }
    const m = new RegExp(`^/admin/pass/${ID}(/card\\.pdf)?$`).exec(p);
    const pass = m ? passes.get(m[1]) : undefined;
    if (!m || !pass) return notFound(res);
    if (m[2]) {
      return respond(res, 200, cardsPdf([{ name: pass.name, code: showCode(pass.code), url: joinUrl(req, pass) }]), 'application/pdf',
        { 'Content-Disposition': `attachment; filename="dreamhouse-card-${slug(pass.name)}.pdf"` });
    }
    return detailPage(req, res, pass);
  }

  return { enabled, handle };
}
