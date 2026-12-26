import rough from 'roughjs';
import { openOverlay, type MiniHost } from '../minigames/overlay';
import { lookName, searchLooks, type Kind, type Look } from '../../avatar/catalog';
import { drawLookIcon, ICON_SIZE } from '../../art/look-icons';
import { config } from '../../game-config';
import { createSlowSearch } from './dressing-search';

const CSS = `
.dm-top{position:absolute;z-index:25;top:max(14px,env(safe-area-inset-top));left:calc(max(14px,env(safe-area-inset-left)) + 180px);
  right:max(14px,env(safe-area-inset-right));height:80px;display:flex;gap:12px;align-items:center}
.dm-top input{flex:1;min-width:0;height:80px;border-radius:40px;border:4px solid #fff;padding:0 28px;font-size:30px;font-family:inherit;background:#fff;color:#2b2733}
.dm-letters{position:absolute;z-index:24;top:calc(max(14px,env(safe-area-inset-top)) + 96px);left:max(14px,env(safe-area-inset-left));
  right:max(14px,env(safe-area-inset-right));height:84px;display:flex;gap:10px;overflow-x:auto;overflow-y:hidden;-webkit-overflow-scrolling:touch;padding:2px 0}
.dm-letters button{flex:0 0 80px;height:80px;border-radius:24px;border:4px solid #fff;background:#3a2c7a;color:#fff;font-size:32px;font-weight:800;font-family:inherit;cursor:pointer;touch-action:manipulation}
.dm-letters button[aria-pressed=true]{background:#ffd23f;color:#5a3b00}
.dm-grid{position:absolute;z-index:22;top:calc(max(14px,env(safe-area-inset-top)) + 192px);left:0;right:0;bottom:0;overflow-y:auto;-webkit-overflow-scrolling:touch;
  padding:8px max(14px,env(safe-area-inset-right)) 40px max(14px,env(safe-area-inset-left));display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;align-content:start;touch-action:pan-y}
.dm-card{min-height:190px;border-radius:24px;border:4px solid #fff;background:#fffdf5;color:#2b2733;display:flex;flex-direction:column;align-items:center;justify-content:space-between;
  padding:8px 6px 10px;font-family:inherit;font-weight:700;font-size:18px;line-height:1.1;cursor:pointer;touch-action:manipulation;box-shadow:0 5px 0 #8a7bd1}
.dm-card:active{transform:translateY(3px);box-shadow:0 2px 0 #8a7bd1}
.arc-ov .dm-card canvas{position:static;inset:auto;width:120px;height:120px}
.dm-msg{grid-column:1/-1;text-align:center;font-size:30px;padding:40px 20px}
.dm-think{position:absolute;z-index:26;top:calc(max(14px,env(safe-area-inset-top)) + 192px);left:0;right:0;bottom:0;display:none;flex-direction:column;align-items:center;justify-content:center;
  gap:18px;background:rgba(11,7,36,.86);font-size:38px;font-weight:800;text-align:center}
.dm-think.on{display:flex}
.dm-spin{font-size:80px;animation:dm-spin 1.4s linear infinite}
@keyframes dm-spin{to{transform:rotate(360deg)}}
`;
let styled = false;

/**
 * The Doodle Make picker: a search bar (slow on purpose), an A-B-C row, and a scrolling grid
 * of pictures, each showing just the item (a shirt, some pants, a hairstyle). Tap a card to pick it; the caller decides
 * what happens next (and closes the picker).
 */
export function openPicker(
  kit: MiniHost,
  kind: Kind,
  onPick: (look: Look) => void,
  onClose?: () => void,
): { close(): void } {
  if (!styled) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    styled = true;
  }
  const ov = openOverlay(kit, { onClose });
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  const top = el('div', 'dm-top');
  const input = el('input', '');
  input.type = 'search';
  input.placeholder = 'Search…';
  input.enterKeyHint = 'search';
  const go = el('button', 'arc-btn gold', '🔍 Search');
  go.type = 'button';
  top.append(input, go);

  const letters = el('div', 'dm-letters');
  const grid = el('div', 'dm-grid');
  const think = el('div', 'dm-think');
  think.append(el('div', 'dm-spin', '⚙️'), el('div', '', 'Robot is thinking…'), el('div', '', 'Scrolling is faster!'));
  ov.root.append(top, letters, grid, think);

  let query = '';
  let letter = '';
  const keys = ['All', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const letterButtons = keys.map((k) => {
    const b = el('button', '', k);
    b.type = 'button';
    b.addEventListener('click', () => { letter = k === 'All' ? '' : k; showLetters(); render(); });
    letters.append(b);
    return b;
  });
  const showLetters = () => letterButtons.forEach((b, i) => b.setAttribute('aria-pressed', String((keys[i] === 'All' ? '' : keys[i]) === letter)));

  // Pictures are drawn only when a card scrolls into view, so hundreds of cards stay smooth on an iPad.
  const seen = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      seen.unobserve(en.target);
      const c = en.target as HTMLCanvasElement & { _look?: Look };
      const ctx = c.getContext('2d')!;
      ctx.scale(2, 2); // drawn at double size so the picture stays crisp
      drawLookIcon(rough.canvas(c), ctx, c._look!);
    }
  }, { root: grid, rootMargin: '200px' });
  ov.cleanup(() => seen.disconnect());

  function render() {
    seen.disconnect();
    grid.replaceChildren();
    grid.scrollTop = 0;
    const found = searchLooks(kind, query, letter);
    if (!found.length) {
      grid.append(el('div', 'dm-msg', 'Nothing yet! Keep scrolling.'));
      return;
    }
    for (const look of found) {
      const card = el('button', 'dm-card');
      card.type = 'button';
      const c = document.createElement('canvas');
      c.width = ICON_SIZE * 2;
      c.height = ICON_SIZE * 2;
      (c as HTMLCanvasElement & { _look?: Look })._look = look;
      card.append(c, el('span', '', lookName(look)));
      card.addEventListener('click', () => onPick(look));
      grid.append(card);
      seen.observe(c);
    }
  }

  const slow = createSlowSearch(
    config.dressingRoom.searchSeconds * 1000,
    (q) => { query = q; render(); },
    (on) => think.classList.toggle('on', on),
  );
  ov.cleanup(() => slow.cancel());
  const submit = () => slow.submit(input.value);
  go.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } e.stopPropagation(); });
  input.addEventListener('keyup', (e) => e.stopPropagation());

  showLetters();
  render();
  return { close: ov.close };
}
