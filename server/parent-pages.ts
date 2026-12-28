/**
 * The parents' pages (decision 0028): /parents (account, children, cards, visits), /houses (a child picks a house),
 * and the admin's Families tab. Plain server-made HTML with forms, no scripts. The rules live in parents.ts.
 *
 * Server-only: `.ts` import extensions and erasable TypeScript only.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ago, baseUrlOf, esc, qrSvg, readForm, redirect, respond, sameOrigin, slug } from './admin-html.ts';
import { HOME } from './house.ts';
import { makeLimiter, page, showCode, type Pass, type Passes } from './passes.ts';
import { cardsPdf } from './pdf.ts';
import { MAX_CHILDREN, cleanEmail, type Invite, type Parent, type Parents } from './parents.ts';
import { sitePage } from './site.ts';

const COOKIE = 'dh_parent';

export function createParentPages(opts: { parents: Parents; passes: Passes; dev?: boolean; publicUrl?: string }) {
  const { parents, passes, dev = false } = opts;
  const baseUrl = baseUrlOf(opts.publicUrl, dev);
  const flags = `${dev ? '' : ' Secure;'} HttpOnly; SameSite=Lax; Path=/parents`;
  /** Per visitor. Never cleared: signing in to your own account must not buy more guesses at somebody else's. */
  const tries = makeLimiter(20, 10 * 60_000);
  /** Per account, for guesses that come from many places. High, so a stranger cannot easily lock a parent out. */
  const guesses = makeLimiter(40, 10 * 60_000);
  /** Sign in, or 'wait' after too many tries. */
  const trySignIn = async (req: IncomingMessage, email: string, password: string | null): Promise<Parent | 'wait' | undefined> => {
    const account = cleanEmail(email) ?? '';
    if (tries.tooMany(req) || guesses.tooMany(req, account)) return 'wait';
    const p = await parents.signIn(email, password);
    if (p) guesses.clear(req, account);
    return p;
  };

  const who = (req: IncomingMessage) => {
    const m = /(?:^|;\s*)dh_parent=([^;\s]+)/.exec(req.headers.cookie ?? '');
    return m ? parents.fromCookie(m[1]) : undefined;
  };
  const enter = (res: ServerResponse, p: Parent, to = '/parents') => redirect(res, to, { 'Set-Cookie': `${COOKIE}=${parents.cookieFor(p)}; Max-Age=5184000;${flags}` });
  const show = (res: ServerResponse, title: string, body: string, status = 200) => respond(res, status, sitePage(title, body));
  const notFound = (res: ServerResponse) => show(res, 'Not found', '<h1>There is nothing here</h1><p><a href="/parents">Go to your family’s page</a></p>', 404);
  const oops = (msg: string) => (msg ? `<p class="problem" role="alert">${esc(msg)}</p>` : '');
  const field = (label: string, name: string, type: string, auto: string, value = '', more = '') =>
    `<label class="field">${label}<input type="${type}" name="${name}" autocomplete="${auto}" value="${esc(value)}" required ${more}></label>`;
  const newPassword = field('Password, at least 10 characters', 'password', 'password', 'new-password', '', 'minlength="10" maxlength="200"');
  const childName = (id: string) => passes.get(id)?.name ?? 'Somebody';
  const names = (ids: string[]) => esc(ids.map(childName).join(', '));
  const card = (req: IncomingMessage, c: Pass) => ({ name: c.name, code: showCode(c.code), url: `${baseUrl(req)}/join?code=${encodeURIComponent(c.code)}` });

  // ---------- signed out ----------

  /** After signing in, only ever go back to one of our own invitation links. */
  const nextOf = (v: string | null) => (/^\/parents\/link\/[\w-]{32}$/.test(v ?? '') ? v! : '');

  const loginPage = (res: ServerResponse, next = '', msg = '', email = '', status = 200) => show(res, 'Parent sign-in', `<h1>Sign in to your family’s page</h1>${oops(msg)}
<form method="post" action="/parents/login" class="sheet"><input type="hidden" name="next" value="${esc(next)}">${field('Email address', 'email', 'email', 'username', email)}${field('Password', 'password', 'password', 'current-password')}
<button class="main" type="submit">Sign in</button></form>
<p>Forgotten your password? Ask the person who invited you. They can send you a link to choose a new one.</p>
<p>No account yet? The game is only open to friends for now, so you need an invitation link.</p>`, status);

  function linkPage(res: ServerResponse, i: Invite, token: string, me: Parent | undefined, msg = '', was: Record<string, string> = {}) {
    const to = `/parents/link/${token}`, status = msg ? 400 : 200;
    if (i.kind === 'reset') return show(res, 'New password', `<h1>Choose a new password</h1>${oops(msg)}<form method="post" action="${to}" class="sheet">${newPassword}<button class="main" type="submit">Save password</button></form>`, status);
    if (i.kind === 'visit') {
      const theirs = esc(parents.house(i.house!)!.name);
      if (!me) return show(res, 'An invitation', `<h1>${theirs} invites your children to come and play</h1><p>Sign in to your family’s page to choose who may go.</p><p><a class="button main" href="/parents/login?next=${encodeURIComponent(to)}">Sign in</a></p>
<p>No account yet? Ask the family who sent you this link. A new family needs an invitation of its own first.</p>`);
      if (me.house === i.house) return show(res, 'An invitation', `<h1>This is the link to your own house</h1><p>Send it to another family. It works once.</p><p><a href="/parents">Go to your family’s page</a></p>`);
      const kids = parents.children(me.house);
      return show(res, 'An invitation', `<h1>Who may play in ${theirs}?</h1>${oops(msg)}<p>They will build there together with the children of that house. The other family sees the names you tick, and has to say yes first. Your own house stays private.</p>
${kids.length ? `<form method="post" action="${to}" class="sheet">${kids.map((c) => `<label class="tick"><input type="checkbox" name="child" value="${c.id}"> ${esc(c.name)}</label>`).join('')}<button class="main" type="submit">Ask to visit</button></form>` : '<p>Add a child on your family’s page first, then open this link again.</p><p><a class="button" href="/parents">Go to your family’s page</a></p>'}`, status);
    }
    const family = i.kind === 'family';
    return show(res, 'Make your account', `<h1>${family ? 'Set up your family’s house' : `Look after ${esc(parents.house(i.house!)!.name)} together`}</h1>
<p>${family ? 'Your children get a Dream House Car of their own to build. Only the families you invite can come in.' : 'You will see the same children and cards as the other grown-up.'}</p>${oops(msg)}
<form method="post" action="${to}" class="sheet">${field('Your name', 'name', 'text', 'name', was.name, 'maxlength="24"')}${family ? field('A name for the house, like “The Fox Family”', 'house', 'text', 'off', was.house, 'maxlength="24"') : ''}
${field('Email address, for signing in', 'email', 'email', 'username', was.email)}${newPassword}
<label class="tick"><input type="checkbox" name="agreed" value="yes" required> <span>I am the parent or guardian of the children I add, and I have read <a href="/privacy" target="_blank" rel="noopener">what the game keeps about them</a>.</span></label>
<button class="main" type="submit">Make my account</button></form>`, status);
  }

  // ---------- signed in ----------

  function homePage(res: ServerResponse, me: Parent, msg = '') {
    const h = parents.house(me.house)!, kids = parents.children(me.house);
    const mine = parents.visits().filter((v) => v.house === me.house), away = parents.visits().filter((v) => v.from === me.house);
    const houseName = (id: string) => esc(parents.house(id)?.name ?? 'Another house');
    const button = (id: string, act: 'yes' | 'end', text: string, main = false) => `<form method="post" action="/parents/visit/${id}/${act}"><button type="submit"${main ? ' class="main"' : ''}>${text}</button></form>`;
    const links = parents.links().filter((i) => i.house === me.house);
    show(res, h.name, `<h1>${esc(h.name)}</h1>${oops(msg)}
${mine.filter((v) => v.state === 'asked').map((v) => `<div class="sheet knock"><h2>${houseName(v.from)} would like to visit</h2><p>${names(v.passes)} would play and build in your house, with your children.</p><div class="row">${button(v.id, 'yes', 'Let them in', true)}${button(v.id, 'end', 'No, thank you')}</div></div>`).join('')}
<h2>Your children</h2>
${kids.length ? `<ul class="kids">${kids.map((c) => `<li><a href="/parents/child/${c.id}"><b>${esc(c.name)}</b><span>${c.paused ? 'Card paused' : c.lastUsed ? `Last played ${esc(ago(c.lastUsed))}` : 'Has not played yet'}</span></a></li>`).join('')}</ul>
<p><a href="/parents/cards.pdf">Print all the cards</a></p>` : '<p>Add a child to get their card. They scan it on the iPad or computer they play on.</p>'}
${kids.length < MAX_CHILDREN ? `<form method="post" action="/parents/add" class="line"><label class="field">First name or nickname<input type="text" name="name" maxlength="24" autocomplete="off" required></label><button${kids.length ? '' : ' class="main"'} type="submit">Add child</button></form>` : `<p>A house has room for ${MAX_CHILDREN} children.</p>`}
<h2>Friends’ houses</h2>
${[...mine.filter((v) => v.state === 'in').map((v) => `<li><span>${names(v.passes)} from ${houseName(v.from)} may play in your house.</span>${button(v.id, 'end', 'Stop the visits')}</li>`),
    ...away.map((v) => `<li><span>${v.state === 'in' ? `${names(v.passes)} may play in ${houseName(v.house)}.` : `You asked if ${names(v.passes)} may visit ${houseName(v.house)}. They have not answered yet.`}</span>${button(v.id, 'end', v.state === 'in' ? 'Stop the visits' : 'Take it back')}</li>`)].join('').replace(/^(.+)$/s, '<ul class="visits">$1</ul>')
  || '<p>Your house is private. Invite a family you know, and their children can come and build with yours.</p>'}
<form method="post" action="/parents/invite"><button name="kind" value="visit" type="submit">Invite a family to your house</button></form>
<h2>Grown-ups</h2><p>${parents.parents().filter((p) => p.house === me.house).map((p) => esc(p.name) + (p.id === me.id ? ' (you)' : '')).join(', ')}</p>
<form method="post" action="/parents/invite"><button name="kind" value="grownup" type="submit">Add another grown-up</button></form>
${links.length ? `<h2>Links nobody has used yet</h2><ul class="visits">${links.map((i) => `<li><span>${i.kind === 'visit' ? 'An invitation to your house' : 'A link for another grown-up'}, works until ${esc(i.expires.slice(0, 10))}</span><form method="post" action="/parents/unlink/${i.id}"><button type="submit">Cancel it</button></form></li>`).join('')}</ul>` : ''}
<p class="foot"><a href="/parents/account">Your account</a></p><form method="post" action="/parents/logout"><button type="submit">Sign out</button></form>`, msg ? 400 : 200);
  }

  function childPage(req: IncomingMessage, res: ServerResponse, c: Pass) {
    const k = card(req, c), at = `/parents/child/${c.id}`, name = esc(c.name);
    show(res, c.name, `<p><a href="/parents">Back to your family</a></p><h1>${name}’s card</h1>
${c.paused ? '<p class="problem">This card is paused. It does not open the game.</p>' : ''}
<div class="sheet card">${qrSvg(k.url)}<div><p>On the iPad or computer ${name} plays on, open the game and scan this. Or type the code:</p><p class="code">${esc(k.code)}</p><p><a class="button main" href="${at}/card.pdf">Print the card</a></p>
<p>Keep it like a house key. Anybody who has it can play as ${name}.</p></div></div>
<h2>${c.paused ? 'Let them play again' : 'Pause'}</h2><p>${c.paused ? 'The same card works again.' : `Signs ${name} out everywhere until you turn it back on.`}</p><form method="post" action="${at}/${c.paused ? 'resume' : 'pause'}"><button type="submit">${c.paused ? 'Turn the card on' : 'Pause the card'}</button></form>
<h2>Lost the card?</h2><p>Make a new one. The old card stops working and ${name} has to scan again.</p><form method="post" action="${at}/newcode"><button type="submit">Make a new card</button></form>
<h2>Change the name</h2><form method="post" action="${at}/rename" class="line"><label class="field">First name or nickname<input type="text" name="name" maxlength="24" value="${name}" autocomplete="off" required></label><button type="submit">Save name</button></form>
<h2>Remove ${name}</h2><p>The card goes for good. What ${name} built stays in the house.</p><form method="post" action="${at}/remove"><label class="tick"><input type="checkbox" name="sure" value="yes" required> Yes, remove ${name}</label><button class="danger" type="submit">Remove ${name}</button></form>`);
  }

  function accountPage(res: ServerResponse, me: Parent, msg = '') {
    const last = me.house !== HOME && parents.parents().filter((p) => p.house === me.house).length === 1;
    show(res, 'Your account', `<p><a href="/parents">Back to your family</a></p><h1>Your account</h1>${oops(msg)}<p>${esc(me.name)}, ${esc(me.email)}</p>
<h2>Name of the house</h2><form method="post" action="/parents/account/house" class="line"><label class="field">House name<input type="text" name="house" maxlength="24" value="${esc(parents.house(me.house)!.name)}" autocomplete="off" required></label><button type="submit">Save name</button></form>
<h2>Change your password</h2><form method="post" action="/parents/account/password" class="sheet">${field('Password now', 'old', 'password', 'current-password')}${newPassword.replace('Password,', 'New password,')}<button type="submit">Save password</button></form>
<h2>Delete your account</h2><p>${last ? 'You are the only grown-up here, so <b>the house goes too</b>: the children’s cards, rooms, drawings and chats. This cannot be undone.' : 'The house and the children’s cards stay.'}</p>
<form method="post" action="/parents/account/delete" class="sheet">${field('Your password', 'old', 'password', 'current-password')}<label class="tick"><input type="checkbox" name="sure" value="yes" required> Yes, delete ${last ? 'my account and the house' : 'my account'}</label><button class="danger" type="submit">Delete</button></form>`, msg ? 400 : 200);
  }

  const sendLink = (req: IncomingMessage, res: ServerResponse, token: string, title: string, text: string) => show(res, title, `<h1>${title}</h1><p>${text}</p>
<p class="link">${esc(`${baseUrl(req)}/parents/link/${token}`)}</p><p>Copy it now, because it is shown only once. It works one time, for 14 days.</p><p><a href="/parents">Back to your family</a></p>`);

  async function handle(req: IncomingMessage, res: ServerResponse, url: URL) {
    const p = url.pathname.replace(/\/+$/, ''), method = req.method ?? 'GET';
    res.setHeader('Referrer-Policy', 'same-origin');
    const me = who(req);
    const token = /^\/parents\/link\/([\w-]{32})$/.exec(p)?.[1];
    const invite = token ? parents.peek(token, 'family', 'grownup', 'visit', 'reset') : undefined;
    const child = /^\/parents\/child\/([a-f0-9]{16}|family)(?:\/([a-z.]+))?$/.exec(p);

    if (method === 'GET' || method === 'HEAD') {
      if (p === '/parents/login') return me ? redirect(res, nextOf(url.searchParams.get('next')) || '/parents') : loginPage(res, nextOf(url.searchParams.get('next')));
      if (p.startsWith('/parents/link/')) return invite ? linkPage(res, invite, token!, me) : show(res, 'Too late', '<h1>This link has been used or is too old</h1><p>Ask for a new one. Already have an account? <a href="/parents/login">Sign in</a></p>', 410);
      if (!me) return redirect(res, '/parents/login');
      if (p === '/parents') return homePage(res, me);
      if (p === '/parents/account') return accountPage(res, me);
      const pdf = (cards: Pass[], name: string) => respond(res, 200, cardsPdf(cards.map((c) => card(req, c))), 'application/pdf', { 'Content-Disposition': `attachment; filename="${name}.pdf"` });
      if (p === '/parents/cards.pdf') return pdf(parents.children(me.house).filter((c) => !c.paused), 'dreamhouse-cards');
      const c = child && parents.childOf(me, child[1]);
      if (c && !child[2]) return childPage(req, res, c);
      if (c && child[2] === 'card.pdf') return pdf([c], `dreamhouse-card-${slug(c.name)}`);
      return notFound(res);
    }
    if (method !== 'POST') return show(res, 'No', '<h1>That does not work here</h1>', 405);
    if (!sameOrigin(req)) return show(res, 'Blocked', '<h1>That form did not come from this site</h1>', 403);
    const form = await readForm(req);
    if (!form) return show(res, 'Bad request', '<h1>That form did not arrive in one piece</h1><p>Go back and try again.</p>', 400);
    const TOO_MANY = 'Too many tries. Wait ten minutes, then try again.';

    if (p === '/parents/login') {
      const next = nextOf(form.get('next')), email = form.get('email') ?? '';
      const who = await trySignIn(req, email, form.get('password'));
      if (who === 'wait') return loginPage(res, next, TOO_MANY, email, 429);
      if (!who) return loginPage(res, next, 'That email address and password do not go together.', email, 403);
      return enter(res, who, next || '/parents');
    }
    if (p.startsWith('/parents/link/')) {
      if (!invite) return redirect(res, p);
      if (invite.kind === 'visit') {
        if (!me) return redirect(res, `/parents/login?next=${encodeURIComponent(p)}`);
        const bad = parents.askToVisit(me, token, form.getAll('child'));
        return bad ? linkPage(res, invite, token!, me, bad) : redirect(res, '/parents');
      }
      if (tries.tooMany(req)) return linkPage(res, invite, token!, me, TOO_MANY);
      if (invite.kind === 'reset') {
        if (!(await parents.setPassword(invite.parent!, form.get('password')))) return linkPage(res, invite, token!, me, 'Choose a password of at least 10 characters.');
        return enter(res, parents.parent(invite.parent!)!);
      }
      const made = await parents.signUp(token, { email: form.get('email'), name: form.get('name'), house: form.get('house'), password: form.get('password'), agreed: form.get('agreed') === 'yes' });
      if (typeof made === 'string') return linkPage(res, invite, token!, me, made, Object.fromEntries(['name', 'house', 'email'].map((k) => [k, form.get(k) ?? ''])));
      return enter(res, made);
    }
    if (p === '/parents/logout') return redirect(res, '/', { 'Set-Cookie': `${COOKIE}=; Max-Age=0;${flags}` });
    if (!me) return redirect(res, '/parents/login');

    if (p === '/parents/add') {
      const c = parents.addChild(me, form.get('name') ?? '');
      return c ? redirect(res, `/parents/child/${c.id}`) : homePage(res, me, 'Write a first name or nickname, with letters or numbers.');
    }
    if (p === '/parents/invite') {
      const kind = form.get('kind') === 'grownup' ? 'grownup' : 'visit';
      const t = parents.invite(kind, { house: me.house });
      if (!t) return homePage(res, me, 'There are already ten links nobody has used. Cancel one first.');
      return kind === 'visit' ? sendLink(req, res, t, 'Invite a family', 'Send this link to a parent you know. They choose which of their children may come, and then you say yes or no here.')
        : sendLink(req, res, t, 'Add another grown-up', 'Send this link to the other grown-up. They will be able to do everything you can do here.');
    }
    const visit = /^\/parents\/visit\/([a-f0-9]{12})\/(yes|end)$/.exec(p), drop = /^\/parents\/unlink\/([a-f0-9]{12})$/.exec(p);
    if (visit) { if (visit[2] === 'yes') parents.letIn(me, visit[1]); else parents.endVisit(me, visit[1]); return redirect(res, '/parents'); }
    if (drop) { parents.dropLink(drop[1], me.house); return redirect(res, '/parents'); }

    if (p === '/parents/account/house') { parents.renameHouse(me.house, form.get('house')); return redirect(res, '/parents/account'); }
    if (p === '/parents/account/password' || p === '/parents/account/delete') {
      const known = await trySignIn(req, me.email, form.get('old'));
      if (known === 'wait') return accountPage(res, me, TOO_MANY);
      if (!known) return accountPage(res, me, 'That is not your password now.');
      if (p.endsWith('/password')) return (await parents.setPassword(me.id, form.get('password'))) ? enter(res, parents.parent(me.id)!) : accountPage(res, me, 'Choose a new password of at least 10 characters.');
      if (form.get('sure') !== 'yes') return accountPage(res, me, 'Tick the box to say you are sure.');
      parents.removeParent(me.id);
      return redirect(res, '/', { 'Set-Cookie': `${COOKIE}=; Max-Age=0;${flags}` });
    }
    const c = child && parents.childOf(me, child[1]);
    if (!c) return notFound(res);
    if (child[2] === 'rename') passes.rename(c.id, form.get('name') ?? '');
    else if (child[2] === 'pause' || child[2] === 'resume') passes.setPaused(c.id, child[2] === 'pause');
    else if (child[2] === 'newcode') passes.newCode(c.id);
    else if (child[2] === 'remove') { if (form.get('sure') === 'yes') { parents.removeChild(me, c.id); return redirect(res, '/parents'); } }
    else return notFound(res);
    return redirect(res, `/parents/child/${c.id}`);
  }

  // ---------- a child who may play in more than one house ----------

  /** /houses, and /play until one is picked. The choice lasts four hours, so tomorrow the game asks again. */
  function houses(req: IncomingMessage, res: ServerResponse, url: URL, pass: Pass) {
    const list = parents.housesFor(pass), pick = list.find((h) => h.id === url.searchParams.get('go'));
    if (pick || list.length === 1) return redirect(res, '/play', { 'Set-Cookie': `dh_house=${(pick ?? list[0]).id}; Path=/; Max-Age=14400; HttpOnly;${dev ? '' : ' Secure;'} SameSite=Lax` });
    respond(res, 200, page('Which house?', `<h1>Which house today?</h1>${list.map((h) => `<a class="btn" href="/houses?go=${h.id}">${esc(h.name)}</a>`).join('')}`));
  }
  const mustPick = (req: IncomingMessage, pass: Pass) => {
    const list = parents.housesFor(pass);
    return list.length > 1 && !list.some((h) => new RegExp(`(?:^|;\\s*)dh_house=${h.id}(?:;|$)`).test(req.headers.cookie ?? ''));
  };

  return { handle, houses, mustPick };
}
