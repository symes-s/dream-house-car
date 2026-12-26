import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanAvatar, clearLooksFor, DEFAULT_AVATAR } from './avatar.ts';
import { catalog, patternInk, lookId, lookName, parseLook, resolveBottom, resolveHair, resolveTop, searchLooks } from './catalog.ts';

test('the top catalog has hundreds of looks', () => {
  assert.ok(catalog('top').length >= 400);
  assert.ok(catalog('bottom').length >= 400);
  assert.ok(catalog('hair').length >= 250);
});

test('every look id round-trips through parseLook', () => {
  for (const kind of ['top', 'bottom', 'hair'] as const) {
    for (const l of catalog(kind)) assert.deepEqual(parseLook(kind, lookId(l)), l);
  }
});

test('garbage look ids are rejected', () => {
  assert.equal(parseLook('top', 'junk'), undefined);
  assert.equal(parseLook('top', 'x'.repeat(5000)), undefined);
  assert.equal(parseLook('top', 42), undefined);
  assert.equal(parseLook('top', 'hoodie:ff6fae:nope'), undefined);
  assert.equal(parseLook('bottom', 'hoodie:ff6fae:stars'), undefined); // a top shape is not a bottom
});

test('cleanAvatar drops a garbage look and keeps a good one', () => {
  assert.equal(cleanAvatar({ topLook: 'garbage' }).topLook, '');
  assert.equal(cleanAvatar({ topLook: 'hoodie:ff6fae:stars' }).topLook, 'hoodie:ff6fae:stars');
  assert.equal(cleanAvatar({ hairLook: { evil: 1 } }).hairLook, '');
});

test('an old save with none of the new fields still resolves to the same look', () => {
  const a = cleanAvatar({ top: 'hoodie', topColor: '#ff6fae' });
  assert.deepEqual(resolveTop(a), { kind: 'top', shape: 'hoodie', color: '#ff6fae', pattern: 'plain' });
  assert.equal(resolveHair(cleanAvatar({ hair: 'none' })), undefined);
  assert.equal(resolveBottom(cleanAvatar({ bottom: 'stripy', bottomColor: '#5fb8ff' })).pattern, 'stripes');
  assert.equal(resolveTop(cleanAvatar({ top: 'stripes' })).pattern, 'stripes');
});

test('a catalog look wins over the legacy fields', () => {
  const a = cleanAvatar({ top: 'tshirt', topColor: '#ff6fae', topLook: 'tank:5fb8ff:checks' });
  assert.deepEqual(resolveTop(a), { kind: 'top', shape: 'tank', color: '#5fb8ff', pattern: 'checks' });
});

test('an avatar wearing three looks with a long name stays under the network limit', () => {
  const a = cleanAvatar({ ...DEFAULT_AVATAR, name: 'Abcdefghijklmnop', topLook: 'longsleeve:ff6fae:hearts', bottomLook: 'overalls:5fb8ff:checks', hairLook: 'pigtails:b07bff:sparkly' });
  assert.ok(JSON.stringify(a).length < 1000);
});

test('search finds by name and says nothing for nonsense', () => {
  const stars = searchLooks('top', 'star');
  assert.ok(stars.length > 0);
  assert.ok(stars.every((l) => lookName(l).toLowerCase().includes('star')));
  assert.deepEqual(searchLooks('top', 'zzzz'), []);
  assert.equal(searchLooks('top', '').length, catalog('top').length);
});

test('the letter filter keeps only names starting with that letter', () => {
  const p = searchLooks('top', '', 'P');
  assert.ok(p.length > 0);
  assert.ok(p.every((l) => lookName(l).startsWith('P')));
});

test('lookName reads like a kid would say it', () => {
  assert.equal(lookName(parseLook('top', 'hoodie:ff6fae:stars')!), 'Pink Starry Hoodie');
  assert.equal(lookName(parseLook('top', 'tshirt:e8574a:plain')!), 'Red T-shirt');
});

test('picking a classic choice clears the matching catalog look', () => {
  assert.deepEqual(clearLooksFor({ top: 'hoodie' }), { top: 'hoodie', topLook: '' });
  assert.deepEqual(clearLooksFor({ bottomColor: '#ffffff' }), { bottomColor: '#ffffff', bottomLook: '' });
  assert.deepEqual(clearLooksFor({ hair: 'long' }), { hair: 'long', hairLook: '' });
  assert.deepEqual(clearLooksFor({ eyes: 'big' }), { eyes: 'big' });
});

test('pattern ink contrasts with the cloth: dark on light colors, white on dark ones', () => {
  assert.equal(patternInk('#ffffff'), '#333333');
  assert.equal(patternInk('#f2e3b3'), '#333333');
  assert.equal(patternInk('#2b2733'), '#ffffff');
  assert.equal(patternInk('#e8574a'), '#ffffff');
});
