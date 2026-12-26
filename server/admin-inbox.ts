/**
 * /admin/requests: what players asked for that Doodle could not build (decision 0027; the list is in requests.ts).
 * admin.ts has already checked the password and where a form came from.
 */
import type { ServerResponse } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { ago, esc, redirect, respond, shell } from './admin-html.ts';
import { houseId } from './house.ts';
import { KIND_WORDS, STATES, brief, bringInOldIdeas, changeRequest, readRequests, sortSoon, type Request, type State } from './requests.ts';

const TITLES: Record<State, string> = { new: 'Waiting for you', yes: 'You said yes: to build', later: 'Not now', done: 'Done' };
const HOME = '/admin/requests';

export function createInbox(opts: { drawings?: () => string; notes?: () => string; families?: { name(id: string): string } }) {
  const read = (): Request[] | undefined => { try { return readRequests(); } catch { return undefined; } };

  /** The tabs on top of the grown-ups' pages. */
  function nav(here: 'players' | 'families' | 'requests') {
    const n = read()?.filter((r) => r.state === 'new').length ?? 0;
    const tab = (id: string, to: string, text: string) => `<a class="btn${id === here ? ' primary' : ''}" href="${to}"${id === here ? ' aria-current="page"' : ''}>${text}</a>`;
    return `<nav>${tab('players', '/admin', 'Players')}${opts.families ? tab('families', '/admin/families', 'Families') : ''}${tab('requests', HOME, `Requests${n ? ` (${n} new)` : ''}`)}</nav>`;
  }

  const row = (r: Request) => `<tr><td><a href="${HOME}/${r.id}"><b>${esc(r.title)}</b></a><br><span class="muted">${esc(r.where)}, ${esc(ago(r.at))}${r.words.length > 1 ? `, asked ${r.words.length} times` : ''}</span></td>
<td>${r.stuck ? '<span class="bad">Doodle got stuck</span><br>' : ''}${r.sorted ? `${esc(KIND_WORDS[r.sorted.kind])}<br><span class="muted">${esc(r.sorted.size)}</span>` : '<span class="muted">not sorted</span>'}</td></tr>`;

  function listPage(res: ServerResponse) {
    const list = read();
    if (!list) return respond(res, 500, shell('Requests', `${nav('requests')}<h1>Requests</h1><p class="bad">The list (requests.json) cannot be read. Nothing was changed. Restore it from a backup.</p>`));
    const part = (s: State) => {
      const rs = list.filter((r) => r.state === s);
      if (!rs.length && s !== 'new') return '';
      return `<h2>${TITLES[s]} (${rs.length})</h2><div class="panel">${rs.length ? `<table><tbody>${rs.map(row).join('')}</tbody></table>` : '<p class="muted">Nothing waiting.</p>'}</div>`;
    };
    respond(res, 200, shell('Requests', `${nav('requests')}<h1>What the kids asked for${opts.families ? ` in ${esc(opts.families.name(houseId()))}` : ''}</h1>
<p>Things Doodle could not build. A helper has sorted them; you decide. Doodle tells the kids your answer.</p>
${STATES.map(part).join('')}
<h2>Tidy up</h2><div class="panel"><form method="post" action="${HOME}/old"><button type="submit">Bring in ideas from older chats</button></form>
<form method="post" action="${HOME}/sort"><button type="submit">Sort the ones not sorted yet</button></form><p class="muted">Sorting takes a few seconds each. Load the page again to see it.</p></div>`));
  }

  function onePage(res: ServerResponse, r: Request) {
    const s = r.sorted;
    const button = (to: State, text: string) => `<button type="submit" name="state" value="${to}"${to === r.state ? ' class="primary" aria-pressed="true"' : ''}>${text}</button>`;
    respond(res, 200, shell(r.title, `${nav('requests')}<p><a href="${HOME}">&larr; All requests</a></p><h1>${esc(r.title)}</h1>
<div class="panel"><p class="muted">${esc(r.by || 'Somebody')}, ${esc(r.where)}, ${esc(ago(r.at))}. ${esc(TITLES[r.state])}.</p>
${r.words.map((w) => `<blockquote>${esc(w)}</blockquote>`).join('')}
${r.drawing ? `<p><img src="${HOME}/${r.id}/drawing" alt="The drawing that came with it"></p>` : ''}
${r.need ? `<p><b>Doodle noted:</b> ${esc(r.need)}</p>` : ''}</div>
<h2>What the helper thinks</h2><div class="panel">${s ? `<p><b>${esc(KIND_WORDS[s.kind])}</b>, ${esc(s.size)}</p><p>${esc(s.why)}</p>${s.plan.length ? `<ol>${s.plan.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>` : ''}${s.question ? `<p><b>To ask:</b> ${esc(s.question)}</p>` : ''}` : '<p class="muted">Not sorted yet.</p>'}
<form method="post" action="${HOME}/${r.id}/sort"><button type="submit">Sort ${s ? 'again' : 'it'}</button></form></div>
<h2>Your answer</h2><div class="panel"><form method="post" action="${HOME}/${r.id}/answer"><p><label>A note for the kids (Doodle passes it on)<br><input type="text" name="note" maxlength="300" size="48" value="${esc(r.note ?? '')}" autocomplete="off"></label></p>
${button('yes', 'Yes, build it')}${button('later', 'Not now')}${button('done', 'It is done')}${r.state === 'new' ? '' : button('new', 'Back to waiting')}</form>
<p class="muted">Yes does not change the game by itself. It gives you a build brief.</p></div>
${r.state === 'yes' ? `<h2>Build it</h2><div class="panel"><p>Download the brief, then in Claude Code, in the game's folder, type <code>/build-request</code> and the path of the file. It works on a branch and shows you before anything is merged.</p><a class="btn primary" href="${HOME}/${r.id}/brief.md">Download the build brief</a></div>` : ''}`));
  }

  function find(p: string) {
    const m = /^\/admin\/requests\/([a-f0-9]{12})(?:\/([a-z.]+))?$/.exec(p);
    const r = m && read()?.find((o) => o.id === m[1]);
    return m && r ? { r, what: m[2] ?? '' } : undefined;
  }
  const notFound = (res: ServerResponse) => respond(res, 404, shell('Not found', '<h1>Not found</h1>'));

  function get(res: ServerResponse, p: string) {
    if (p === HOME) return listPage(res);
    const f = find(p);
    if (!f) return notFound(res);
    if (f.what === '') return onePage(res, f.r);
    if (f.what === 'brief.md' && f.r.state === 'yes') return respond(res, 200, brief(f.r), 'text/markdown; charset=utf-8', { 'Content-Disposition': `attachment; filename="build-request-${f.r.id}.md"` });
    if (f.what === 'drawing' && f.r.drawing && opts.drawings) {
      const name = path.basename(f.r.drawing);
      try { return respond(res, 200, fs.readFileSync(path.join(opts.drawings(), name)), name.endsWith('.png') ? 'image/png' : 'image/jpeg'); } catch { /* gone */ }
    }
    return notFound(res);
  }

  function post(res: ServerResponse, p: string, form: URLSearchParams) {
    if (p === `${HOME}/old`) {
      if (opts.notes) for (const r of bringInOldIdeas(opts.notes())) sortSoon(r.id);
      return redirect(res, HOME);
    }
    if (p === `${HOME}/sort`) {
      for (const r of read() ?? []) if (!r.sorted && r.state === 'new') sortSoon(r.id);
      return redirect(res, HOME);
    }
    const f = find(p);
    if (!f) return notFound(res);
    if (f.what === 'sort') sortSoon(f.r.id);
    else if (f.what === 'answer') {
      const state = STATES.find((s) => s === form.get('state'));
      changeRequest(f.r.id, { ...(state ? { state } : {}), note: form.get('note') ?? '' });
    } else return notFound(res);
    return redirect(res, `${HOME}/${f.r.id}`);
  }

  return { nav, get, post };
}
