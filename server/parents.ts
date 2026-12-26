/**
 * Parent accounts (decision 0028): who may look after which house, and which houses their children may visit.
 * Kept in DATA_DIR/parents.json (0600). Children have no account, only a card (passes.ts).
 *
 * Nobody can sign up without a link from somebody:
 *   family    a new family with a house of its own. Only the grown-up who runs the game can make one.
 *   grownup   a second grown-up for the same house
 *   visit     another family may ask to play in this house. The house still has to say yes.
 *   reset     choose a new password
 * A link works once, for 14 days, and only its fingerprint is kept.
 *
 * Server-only: `.ts` import extensions and erasable TypeScript only.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { HOME, makeHouse, removeHouse } from './house.ts';
import { cleanName, hmacHex, same, type Pass, type Passes } from './passes.ts';

export type House = { id: string; name: string; created: string; paused?: boolean };
export type Parent = { id: string; email: string; name: string; house: string; password: string; created: string; agreed: string; seen?: string };
export type InviteKind = 'family' | 'grownup' | 'visit' | 'reset';
export type Invite = { id: string; print: string; kind: InviteKind; expires: string; house?: string; parent?: string; note?: string };
export type Visit = { id: string; house: string; from: string; passes: string[]; state: 'asked' | 'in'; at: string };
type Data = { houses: House[]; parents: Parent[]; invites: Invite[]; visits: Visit[] };

export const MAX_CHILDREN = 8;
const DAYS = 86400_000;
const LINK_DAYS = 14, SIGNED_IN_DAYS = 60, MAX_LINKS = 10;
const newId = (bytes = 6) => crypto.randomBytes(bytes).toString('hex');
const print = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

export const cleanEmail = (v: unknown): string | undefined => {
  const e = String(v ?? '').trim().toLowerCase();
  return e.length <= 200 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:.]{2,}$/.test(e) ? e : undefined;
};
export const goodPassword = (v: unknown): v is string => typeof v === 'string' && v.length >= 10 && v.length <= 200;

const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const scrypt = (pw: string, salt: string) => new Promise<string>((ok, no) => crypto.scrypt(pw.normalize('NFKC'), salt, 32, COST, (e, key) => (e ? no(e) : ok(key.toString('hex')))));
async function hash(pw: string) { const salt = newId(16); return `${salt}.${await scrypt(pw, salt)}`; }
async function matches(pw: string, stored: string) { const [salt, key] = stored.split('.'); return same(await scrypt(pw, salt), key ?? ''); }
const NOBODY = `${'0'.repeat(32)}.${'0'.repeat(64)}`;

export type Parents = ReturnType<typeof createParents>;

export function createParents(opts: { file: string; secret: string; passes: Passes; now?: () => number }) {
  const { file, secret, passes } = opts;
  const clock = opts.now ?? Date.now;
  let d: Data = { houses: [], parents: [], invites: [], visits: [] };

  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8')) as Data;
    for (const k of ['houses', 'parents', 'invites', 'visits'] as const) if (!Array.isArray(j[k])) throw new Error(`${file}: ${k} is not a list`);
    d = j;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; // a broken file stops startup: never drop everybody's accounts
  }
  if (!d.houses.some((h) => h.id === HOME)) d.houses.unshift({ id: HOME, name: 'The first house', created: new Date(clock()).toISOString() });

  function save() {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(d, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, file);
  }
  const stamp = () => new Date(clock()).toISOString();
  const house = (id: string) => d.houses.find((h) => h.id === id);
  const parent = (id: string) => d.parents.find((p) => p.id === id);
  const homeOf = (p: Pass) => p.house ?? HOME;

  // ---------- links ----------

  function invite(kind: InviteKind, more: { house?: string; parent?: string; note?: string } = {}): string | undefined {
    d.invites = d.invites.filter((i) => Date.parse(i.expires) > clock() && !(kind === 'reset' && i.kind === 'reset' && i.parent === more.parent));
    if (more.house && d.invites.filter((i) => i.house === more.house).length >= MAX_LINKS) return undefined;
    const token = crypto.randomBytes(24).toString('base64url');
    d.invites.push({ id: newId(), print: print(token), kind, expires: new Date(clock() + (kind === 'reset' ? 2 : LINK_DAYS) * DAYS).toISOString(), ...more });
    save();
    return token;
  }
  /** Look, without using it up: message apps open links to make previews. */
  function peek(token: unknown, ...kinds: InviteKind[]): Invite | undefined {
    const p = print(String(token ?? ''));
    return d.invites.find((i) => same(i.print, p) && kinds.includes(i.kind) && Date.parse(i.expires) > clock() && (!i.house || !!house(i.house)));
  }
  const spend = (i: Invite) => { d.invites = d.invites.filter((o) => o.id !== i.id); };

  // ---------- accounts ----------

  async function signUp(token: unknown, form: { email: unknown; name: unknown; house?: unknown; password: unknown; agreed: boolean }): Promise<Parent | string> {
    const email = cleanEmail(form.email), name = cleanName(form.name), houseName = cleanName(form.house);
    if (!peek(token, 'family', 'grownup')) return 'This link has been used or is too old. Ask for a new one.';
    if (!name) return 'Write your name.';
    if (!email) return 'That email address does not look right.';
    if (peek(token, 'family') && !houseName) return 'Give your family’s house a name.';
    if (!goodPassword(form.password)) return 'Choose a password of at least 10 characters.';
    if (!form.agreed) return 'Tick the box to say yes for your children.';
    if (d.parents.some((p) => p.email === email)) return 'There is already an account with that email address. Sign in instead.';
    const password = await hash(form.password);
    // time has passed: look again, so a double press cannot use one link twice
    const i = peek(token, 'family', 'grownup');
    if (!i || d.parents.some((p) => p.email === email)) return 'This link has been used. Sign in instead.';
    let at = i.house;
    if (i.kind === 'family') {
      at = newId();
      makeHouse(at);
      d.houses.push({ id: at, name: houseName!, created: stamp() });
    }
    const p: Parent = { id: newId(8), email, name, house: at!, password, created: stamp(), agreed: stamp() };
    d.parents.push(p);
    spend(i);
    save();
    return p;
  }

  async function signIn(email: unknown, pw: unknown): Promise<Parent | undefined> {
    const p = d.parents.find((o) => o.email === cleanEmail(email));
    const ok = await matches(String(pw ?? '').slice(0, 200), p?.password ?? NOBODY); // same work either way: the time says nothing
    if (!p || !ok || house(p.house)?.paused) return undefined;
    p.seen = stamp();
    save();
    return p;
  }

  async function setPassword(id: string, pw: unknown): Promise<boolean> {
    if (!goodPassword(pw)) return false;
    const password = await hash(pw);
    const p = parent(id);
    if (!p) return false;
    p.password = password; // every other device is signed out: the cookie is signed with it
    d.invites = d.invites.filter((i) => !(i.kind === 'reset' && i.parent === id));
    save();
    return true;
  }

  const sign = (p: Parent, until: number) => hmacHex(secret, `parent:${p.id}:${until}:${p.password}`);
  function cookieFor(p: Parent) { const until = clock() + SIGNED_IN_DAYS * DAYS; return `${p.id}.${until}.${sign(p, until)}`; }
  function fromCookie(value: string): Parent | undefined {
    const m = /^([a-f0-9]{16})\.(\d{13})\.([a-f0-9]{64})$/.exec(value);
    const p = m && parent(m[1]);
    if (!m || !p || Number(m[2]) < clock() || !same(m[3], sign(p, Number(m[2]))) || house(p.house)?.paused) return undefined;
    return p;
  }

  /** The account goes. The last grown-up of a house takes the cards, the house and everything in it with them. */
  function removeParent(id: string) {
    const p = parent(id);
    if (!p) return;
    d.parents = d.parents.filter((o) => o.id !== id);
    d.invites = d.invites.filter((i) => i.parent !== id);
    if (p.house !== HOME && !d.parents.some((o) => o.house === p.house)) dropHouse(p.house);
    save();
  }
  function dropHouse(id: string) {
    for (const c of passes.list()) if (homeOf(c) === id) passes.remove(c.id);
    d.visits = d.visits.filter((v) => v.house !== id && v.from !== id);
    d.invites = d.invites.filter((i) => i.house !== id);
    d.houses = d.houses.filter((h) => h.id !== id);
    removeHouse(id);
  }

  // ---------- children ----------

  const children = (houseId: string) => passes.list().filter((c) => homeOf(c) === houseId);
  function addChild(p: Parent, name: string): Pass | undefined {
    return children(p.house).length >= MAX_CHILDREN ? undefined : passes.create(name, p.house);
  }
  /** Only a child of this parent's own house. */
  const childOf = (p: Parent, id: string) => children(p.house).find((c) => c.id === id);
  function removeChild(p: Parent, id: string) {
    if (!childOf(p, id)) return;
    passes.remove(id);
    d.visits = d.visits.map((v) => ({ ...v, passes: v.passes.filter((x) => x !== id) })).filter((v) => v.passes.length);
    save();
  }

  // ---------- visiting ----------

  function askToVisit(p: Parent, token: unknown, ids: string[]): string | undefined {
    const i = peek(token, 'visit');
    if (!i) return 'This link has been used or is too old. Ask for a new one.';
    if (i.house === p.house) return 'That is your own house. Send the link to another family.';
    const mine = [...new Set(ids)].filter((id) => childOf(p, id));
    if (!mine.length) return 'Choose at least one child.';
    d.visits = d.visits.filter((v) => !(v.house === i.house && v.from === p.house && v.state === 'asked'));
    d.visits.push({ id: newId(), house: i.house!, from: p.house, passes: mine, state: 'asked', at: stamp() });
    spend(i);
    save();
    return undefined;
  }
  /** The house that was asked says yes. */
  function letIn(p: Parent, id: string) {
    const v = d.visits.find((o) => o.id === id && o.house === p.house);
    if (v) { v.state = 'in'; save(); }
  }
  /** Either side can end it, at any time. */
  function endVisit(p: Parent, id: string) {
    d.visits = d.visits.filter((v) => !(v.id === id && (v.house === p.house || v.from === p.house)));
    save();
  }

  /** Every house a card opens: its own first. None when its own family is paused. */
  function housesFor(c: Pass): House[] {
    const own = house(homeOf(c));
    if (!own || own.paused) return [];
    const more = d.visits.filter((v) => v.state === 'in' && v.passes.includes(c.id)).map((v) => house(v.house)).filter((h): h is House => !!h && !h.paused);
    return [...new Map([own, ...more].map((h) => [h.id, h])).values()];
  }

  /** The house a card is in now: the one it chose (cookie dh_house) if it is allowed there, else its own. */
  function houseNow(c: Pass, cookies: string): string | undefined {
    const open = housesFor(c), want = /(?:^|;\s*)dh_house=([a-z0-9]{1,12})(?:;|$)/.exec(cookies)?.[1];
    return (open.find((h) => h.id === want) ?? open[0])?.id;
  }

  return {
    houseNow, invite, peek, signUp, signIn, setPassword, cookieFor, fromCookie, removeParent, children, addChild, childOf, removeChild, askToVisit, letIn, endVisit, housesFor, parent, house,
    houses: () => d.houses, parents: () => d.parents, visits: () => d.visits,
    links: () => d.invites.filter((i) => Date.parse(i.expires) > clock()),
    dropLink(id: string, onlyFor?: string) { d.invites = d.invites.filter((i) => i.id !== id || (onlyFor !== undefined && i.house !== onlyFor)); save(); },
    renameHouse(id: string, name: unknown) { const h = house(id), n = cleanName(name); if (h && n) { h.name = n; save(); } },
    pauseHouse(id: string, paused: boolean) { const h = house(id); if (h && id !== HOME) { h.paused = paused; save(); } },
  };
}
