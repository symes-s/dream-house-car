import test from 'node:test';
import assert from 'node:assert/strict';
import type { Room } from '../game-config.ts';
import { roomWidth } from '../three/floors.ts';
import { FIXED } from './fixed.ts';
import { existsSync, readFileSync } from 'node:fs';
import { posters } from '../../content/posters.ts';
import { KINDS, PARCEL, footprint, guessKind, kindOf, pointsOf, type Piece } from './pieces.ts';
import { MAX_PIECES, applyInside, applyOne, blockOf, cleanPiece, describeInside, fixedOf, freeSpot, insideOf, isSolid, parseInside, restsAt, wayIsClear, type InEdit, type Inner } from './rules.ts';

const room = (id: string, more: Partial<Room> = {}): Room => ({ id, name: id, size: 'normal', purpose: '', things: [], trouble: '', next_to: [], her_words: '', ...more });
const piece = (kind: string, x: number, z: number, more: Partial<Piece> = {}): Piece => ({ id: `${kind}-${x}-${z}`, kind, x, z, turn: 0, scale: 1, ...more });
const empty: Inner = { pieces: [], away: [], look: {} };
const put = (p: Piece): InEdit => ({ t: 'put', piece: p });
const den = room('den', { inside: [] });

test('a hero poster hangs on the wall, is found by its name, and says who took the photo', () => {
  assert.equal(guessKind('a robot poster'), guessKind('robot'));
  for (const [id, p] of Object.entries(posters)) {
    assert.equal(guessKind(`a photo of ${p.name}`), `poster-${id}`);
    const k = KINDS[`poster-${id}`], file = new URL(`../../public${p.image}`, import.meta.url);
    assert.ok(k.wall && k.photo && existsSync(file) && p.credit, id);
    assert.ok(readFileSync(new URL('../../public/posters/CREDITS.md', import.meta.url), 'utf8').includes(p.image.split('/').pop()!));
    assert.ok(cleanPiece({ id: 'a', kind: `poster-${id}`, x: 1, z: 1 }));
  }
});

test('every ready-made piece is sensible: it stands on the floor, fits a small room and its words find it', () => {
  for (const [key, k] of [...Object.entries(KINDS), ['parcel', PARCEL] as const]) {
    const f = footprint(piece(key, 0, 0));
    assert.ok(f.x1 - f.x0 < 3 && f.z1 - f.z0 < 3 && f.top < 3.6, key);
    if (!k.wall) assert.ok(Math.min(...k.parts.flatMap((p) => pointsOf(p).map((q) => q[1]))) < 0.12, `${key} floats`);
    if (key !== 'parcel') assert.equal(guessKind(k.name), key, `"${k.name}"`);
  }
  assert.ok(Object.keys(KINDS).length >= 40);
});

test('words find the piece they mean', () => {
  for (const [words, kind] of [['a cat bed', 'petbed'], ['bunk beds', 'bunk'], ['a fluffy rug', 'rug'], ['glow stars', 'fairylights'], ['a fish tank', 'fishtank'], ['a big TV', 'tv'], ['a zorble', undefined]] as const) assert.equal(guessKind(words), kind, words);
});

test('nobody can block a doorway or the way through', () => {
  assert.equal(applyOne(den, empty, put(piece('sofa', -3.5, 0))), 'blocks');
  assert.equal(typeof applyOne(den, empty, put(piece('rug', -3, 0))), 'object'); // you walk over a rug
  // a wall of wardrobes across the room: the last one that would close it is refused
  let i = empty, refused = 0;
  for (const z of [-3.5, -2.25, -1, 0.25, 1.5, 2.75, 3.5]) { const next = applyOne(den, i, put(piece('wardrobe', 0, z, { turn: 2 }))); if (typeof next === 'string') refused++; else i = next; }
  assert.ok(refused >= 1);
  assert.ok(wayIsClear(8, i.pieces.map(blockOf)));
});

test('pieces stay inside the walls, and wall things go to a wall', () => {
  const i = applyInside(den, empty, [put(piece('bed', 8, 8)), put(piece('picture', 1, 1))]).inner;
  const b = blockOf(i.pieces[0]);
  assert.ok(b.x + b.w / 2 < 4 && b.z + b.d / 2 < 4);
  assert.ok(i.pieces[1].z > 3.6 && i.pieces[1].turn === 4);
});

test('a room nobody has laid out sets out its list, the same way every time, with room to walk', () => {
  const r = room('pet-corner', { things: ['a cat bed', 'a ball', 'a rug', 'a zorble', 'secret door', 'password: x'] });
  const i = insideOf(r);
  assert.deepEqual(i.pieces.map((p) => p.kind), ['petbed', 'ball', 'rug', 'parcel', 'toybox']);
  assert.deepEqual(insideOf(r), i);
  assert.ok(wayIsClear(roomWidth(r), i.pieces.filter(isSolid).map(blockOf)));
  assert.equal(insideOf({ ...r, inside: [] }).pieces.length, 0); // somebody emptied it
  assert.equal(insideOf(room('arcade', { things: ['machines'] })).pieces.length, 0); // a built room has its own
});

test('friends add to each other: both pieces stay, a taken-out piece waits and can come back', () => {
  const mine = applyInside(den, empty, [put(piece('cat', 2, 2, { id: 'cat' }))]).inner;
  const { inner, skipped } = applyInside(den, mine, [put(piece('cat', -2, 2, { id: 'cat' })), { t: 'set', id: 'cat', to: { color: '#112233' } }, { t: 'away', id: 'nobody' }]);
  assert.deepEqual([inner.pieces.map((p) => p.id), skipped], [['cat', 'cat-2'], 1]);
  assert.deepEqual(inner.pieces.map((p) => p.color), [undefined, '#112233']); // the edit follows my cat, not my friend's
  const out = applyInside(den, inner, [{ t: 'away', id: 'cat' }]).inner;
  assert.deepEqual([out.pieces.length, out.away[0].id], [1, 'cat']);
  const back = applyInside(den, out, [put(out.away[0])]).inner;
  assert.deepEqual([back.pieces.length, back.away.length], [2, 0]);
  assert.equal(describeInside('Den', mine, inner), 'put a cat in Den');
  assert.equal(describeInside('Den', inner, out), 'took the cat out of Den');
});

test('a full room takes no more', () => {
  const i: Inner = { ...empty, pieces: Array.from({ length: MAX_PIECES }, (_, n) => piece('flower', 1, 1, { id: `f${n}` })) };
  assert.equal(applyOne(den, i, put(piece('flower', 2, 2))), 'full');
});

test('nonsense from the wire is refused or tidied', () => {
  assert.equal(parseInside([{ t: 'explode' }]), undefined);
  assert.equal(parseInside([{ t: 'put', piece: { id: 'a', kind: 'constructor', x: 0, z: 0 } }]), undefined);
  assert.equal(parseInside([{ t: 'set', id: 'a', to: { x: NaN } }]), undefined);
  assert.equal(cleanPiece({ id: 'a', kind: 'made', parts: [] }), undefined);
  assert.equal(cleanPiece({ id: 'a', kind: 'bed', does: 'slide' }), undefined);
  const p = cleanPiece({ id: 'a', kind: 'made', x: 1, z: 1, name: '<b>Blob</b>', secret: 1, parts: [{ s: 'ball', x: 99, y: 0, z: 0, w: 50, h: 1, d: 1, c: '@' }] })!;
  assert.deepEqual([p.name, p.parts![0].x, p.parts![0].w, 'secret' in p], ['bBlob/b', 1.5, 3, false]);
});

test('a little thing stands on the table under it', () => {
  const t = piece('table', 1, 2);
  assert.ok(restsAt(piece('cake', 1.2, 2), [t]) > 0.7);
  assert.equal(restsAt(piece('cake', 3, 2), [t]), 0);
  assert.equal(restsAt(piece('sofa', 1, 2), [t]), 0);
});

test('the built rooms have a way through, and there is still space to decorate them', () => {
  for (const [key, f] of Object.entries(FIXED)) {
    const blocks = f.solids.map(([x, z, w, d]) => ({ x, z, w, d }));
    assert.ok(wayIsClear(f.w, blocks, f.uses, key !== 'iceCreamShop' || true), key);
  }
  const arcade = room('arcade', { size: 'big' });
  assert.ok(fixedOf(arcade));
  const spot = freeSpot(arcade, [], piece('plant', 0, 0))!;
  assert.ok(spot && kindOf(spot));
  assert.equal(applyOne(arcade, empty, { t: 'look', look: { wall: '#ffffff' } }), 'gone'); // its colours are its own
});
