import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { FRONT_PAGE } from './site.ts';

test('the front page works without its script: words, both buttons and the car are in the page', () => {
  for (const s of ['href="/scan"', 'href="/parents"', 'an AI helper', '/site/car.webp', 'id="sign-in"', 'href="#sign-in"']) assert.ok(FRONT_PAGE.includes(s), s);
  assert.equal(FRONT_PAGE.match(/<h1/g)?.length, 1);
});

test('every picture and script the front page asks for exists', () => {
  const ride = fs.readFileSync('public/site/ride.js', 'utf8');
  for (const [, f] of (FRONT_PAGE + ride).matchAll(/\/site\/([\w-]+\.\w+)/g)) assert.ok(fs.existsSync(`public/site/${f}`) || /^car(-|\.json)/.test(f), f);
});

test('the car pieces fit the picture', { skip: !fs.existsSync('public/site/car.json') }, () => {
  const c = JSON.parse(fs.readFileSync('public/site/car.json', 'utf8'));
  assert.ok(c.wheels.length > 0);
  for (const x of c.wheels) assert.ok(x > 0 && x < c.w);
  for (const r of c.rooms) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= c.w && r.y + r.h <= c.h);
});
