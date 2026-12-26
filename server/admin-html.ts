/** Small helpers the grown-ups' pages share: plain server-made HTML, no scripts. Everything shown goes through `esc`. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import QRCode from 'qrcode';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function ago(iso?: string) {
  if (!iso) return 'never';
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (!Number.isFinite(s)) return 'never';
  const f = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;
  if (s < 90) return 'just now';
  if (s < 3600) return f(Math.round(s / 60), 'minute');
  if (s < 86400) return f(Math.round(s / 3600), 'hour');
  if (s < 86400 * 60) return f(Math.round(s / 86400), 'day');
  return f(Math.round(s / (86400 * 30)), 'month');
}

const STYLE = `
:root{color-scheme:light dark;--bg:#f6f4ee;--fg:#222;--card:#fff;--line:#d8d3c6;--accent:#1d5fd0;--bad:#b3261e;--ok:#1b7a3a}
@media(prefers-color-scheme:dark){:root{--bg:#1c1b18;--fg:#eee;--card:#27261f;--line:#454236;--accent:#7fb0ff;--bad:#ff8a80;--ok:#7fd99a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.45 system-ui,sans-serif;padding:16px}
main{max-width:860px;margin:0 auto}h1{margin:.2em 0 .6em;font-size:26px}h2{font-size:19px;margin:1.4em 0 .5em}
.panel{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:12px 0;overflow-x:auto}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
code,.mono{font-family:ui-monospace,Menlo,monospace}.code{font:700 26px ui-monospace,Menlo,monospace;letter-spacing:1px;word-break:break-all}
a{color:var(--accent)}.btn,button{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 18px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--fg);font:600 16px system-ui,sans-serif;text-decoration:none;cursor:pointer;margin:4px 6px 4px 0}
.primary{background:var(--accent);color:#fff;border-color:var(--accent)}.danger{color:var(--bad);border-color:var(--bad)}
input[type=text],input[type=password],input[type=email]{min-height:48px;padding:0 12px;font-size:16px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--fg);max-width:100%}
.ok{color:var(--ok);font-weight:700}.bad{color:var(--bad);font-weight:700}.muted{opacity:.7}
.warn{border-left:4px solid var(--bad);padding-left:10px}svg.qr{width:260px;max-width:100%;height:auto;background:#fff;border:1px solid var(--line)}
blockquote{margin:12px 0;padding:4px 14px;border-left:4px solid var(--accent);font-size:19px}.panel img{max-width:100%;max-height:420px;border:1px solid var(--line);border-radius:8px;background:#fff}td{overflow-wrap:anywhere}
label.chk{display:inline-flex;align-items:center;gap:8px;min-height:48px}label.chk input{width:24px;height:24px}
`;

export const shell = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>${STYLE}</style></head>
<body><main>${body}</main></body></html>`;

export function respond(res: ServerResponse, status: number, body: string | Buffer, type = 'text/html; charset=utf-8', extra: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(body);
}
export const redirect = (res: ServerResponse, to: string, extra: Record<string, string> = {}) =>
  void res.writeHead(303, { Location: to, 'Cache-Control': 'no-store', ...extra }).end();

export async function readForm(req: IncomingMessage): Promise<URLSearchParams | undefined> {
  const type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/x-www-form-urlencoded') return undefined;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 4096) return undefined;
    chunks.push(c as Buffer);
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
}

export function qrSvg(text: string) {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
  return `<svg class="qr" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

export const slug = (name: string) => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'player';

// A page served with Referrer-Policy: no-referrer makes the browser send "Origin: null" on its own form posts,
// so also accept Sec-Fetch-Site: same-origin (set by the browser itself; pages can't forge it).
export const sameOrigin = (req: IncomingMessage) => {
  if (req.headers['sec-fetch-site'] === 'same-origin') return true;
  const o = req.headers.origin;
  if (typeof o !== 'string' || o === 'null' || !req.headers.host) return false;
  try { return new URL(o).host === req.headers.host; } catch { return false; }
};

/** Our own address, for links and QR codes. */
export const baseUrlOf = (publicUrl: string | undefined, dev: boolean) => (req: IncomingMessage) => {
  if (publicUrl) return publicUrl.replace(/\/+$/, '');
  const host = String(req.headers.host ?? 'localhost').replace(/[^a-z0-9.:\-\[\]]/gi, '') || 'localhost';
  return `${dev ? 'http' : 'https'}://${host}`;
};
