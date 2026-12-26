/** /admin/families (decision 0028): invite a family, pause a house, open its inbox. admin.ts has checked the password already. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ago, baseUrlOf, esc, redirect, respond, shell } from './admin-html.ts';
import { HOME, inHouse } from './house.ts';
import { readRequests } from './requests.ts';
import type { Parents } from './parents.ts';

const AT = '/admin/families';
export type Families = ReturnType<typeof createFamilies>;

export function createFamilies(opts: { parents: Parents; dev?: boolean; publicUrl?: string }) {
  const { parents, dev = false } = opts;
  const baseUrl = baseUrlOf(opts.publicUrl, dev);
  const waiting = (id: string) => { try { return inHouse(id, () => readRequests().filter((r) => r.state === 'new').length); } catch { return 0; } };
  const name = (id: string) => parents.house(id)?.name ?? 'A house that is gone';
  const button = (to: string, text: string, more = '') => `<form method="post" action="${AT}${to}" style="display:inline">${more}<button type="submit">${text}</button></form>`;

  function get(res: ServerResponse, nav: string) {
    const houses = parents.houses().map((h) => {
      const grown = parents.parents().filter((p) => p.house === h.id), n = waiting(h.id);
      return `<h2>${esc(h.name)}${h.paused ? ' <span class="bad">(paused)</span>' : ''}</h2><div class="panel"><p>${parents.children(h.id).length} children. ${n ? `<b>${n} new requests.</b>` : 'No new requests.'}</p>
${grown.length ? `<table><tbody>${grown.map((p) => `<tr><td>${esc(p.name)}<br><span class="muted">${esc(p.email)}, last signed in ${esc(ago(p.seen))}</span></td><td>${button(`/reset/${p.id}`, 'Link for a new password')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No parent has an account here yet.</p>'}
${button(`/open/${h.id}`, 'Open its requests')}${button(`/grownup/${h.id}`, 'Link for a grown-up')}${h.id === HOME ? '' : button(`/${h.paused ? 'resume' : 'pause'}/${h.id}`, h.paused ? 'Let them in again' : 'Pause the whole house')}</div>`;
    }).join('');
    const links = parents.links().filter((i) => i.kind === 'family');
    respond(res, 200, shell('Families', `${nav}<h1>Families</h1><p>Every family has a house of its own. Only you can invite a new one.</p>
<div class="panel"><form method="post" action="${AT}/invite"><label>Who is it for? (only you see this)<br><input type="text" name="note" maxlength="40" autocomplete="off" required></label> <button class="primary" type="submit">Invite a family</button></form></div>
${links.length ? `<h2>Invitations nobody has used yet</h2><div class="panel"><table><tbody>${links.map((i) => `<tr><td>${esc(i.note ?? '')}<br><span class="muted">works until ${esc(i.expires.slice(0, 10))}</span></td><td>${button(`/unlink/${i.id}`, 'Cancel it')}</td></tr>`).join('')}</tbody></table></div>` : ''}${houses}`));
  }

  function post(req: IncomingMessage, res: ServerResponse, p: string, form: URLSearchParams, nav: string) {
    const [, act, id = ''] = /^\/admin\/families\/([a-z]+)(?:\/([a-z0-9]+))?$/.exec(p) ?? [];
    const link = (token: string | undefined, days: number, text: string) => respond(res, 200, shell('A link to send', `${nav}<h1>A link to send</h1><p>${text}</p>
<div class="panel"><p class="mono" style="overflow-wrap:anywhere;user-select:all;-webkit-user-select:all">${token ? esc(`${baseUrl(req)}/parents/link/${token}`) : 'There are too many unused links for this house. Cancel some first.'}</p></div><p>Copy it now, because it is shown only once. It works one time, for ${days} days.</p><p><a href="${AT}">Back to families</a></p>`));
    if (act === 'invite') return link(parents.invite('family', { note: (form.get('note') ?? '').trim().slice(0, 40) }), 14, 'Send this to the parent. They make an account, and their family gets a new house.');
    if (act === 'reset' && parents.parent(id)) return link(parents.invite('reset', { parent: id }), 2, `Send this to ${esc(parents.parent(id)!.name)} to choose a new password. Be sure it is really them who asked.`);
    if (act === 'unlink') { parents.dropLink(id); return redirect(res, AT); }
    if (!parents.house(id)) return respond(res, 404, shell('Not found', '<h1>Not found</h1>'));
    if (act === 'grownup') return link(parents.invite('grownup', { house: id }), 14, `Whoever opens this can look after ${esc(name(id))}: its children, cards and visits.`);
    if (act === 'open') return redirect(res, '/admin/requests', { 'Set-Cookie': `dh_look=${id}; Path=/admin; HttpOnly;${dev ? '' : ' Secure;'} SameSite=Strict` });
    if (act === 'pause' || act === 'resume') parents.pauseHouse(id, act === 'pause');
    return redirect(res, AT);
  }

  return { get, post, name, has: (id: string) => !!parents.house(id) };
}
