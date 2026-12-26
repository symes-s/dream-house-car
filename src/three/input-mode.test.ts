import test from 'node:test';
import assert from 'node:assert/strict';
import { inputMode, type InputEnv } from './input-mode.ts';

const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
const WIN_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36';
const env = (o: Partial<InputEnv>): InputEnv => ({ maxTouchPoints: 0, userAgent: MAC_UA, platform: 'MacIntel', anyCoarse: false, anyFine: true, anyHover: true, ...o });

test('a plain desktop is desktop', () => assert.equal(inputMode(env({})), 'desktop'));
test('iPad (touch only) is touch', () =>
  assert.equal(inputMode(env({ maxTouchPoints: 5, userAgent: IPAD_UA, platform: 'iPad', anyCoarse: true, anyFine: false, anyHover: false })), 'touch'));
test('iPad with a trackpad (fine + hover) stays touch', () =>
  assert.equal(inputMode(env({ maxTouchPoints: 5, userAgent: IPAD_UA, platform: 'iPad', anyCoarse: true, anyFine: true, anyHover: true })), 'touch'));
test('iPadOS posing as a Mac with touch points and a trackpad stays touch', () =>
  assert.equal(inputMode(env({ maxTouchPoints: 5, anyCoarse: true })), 'touch'));
test('an iPad UA is touch even if touch points are missing', () =>
  assert.equal(inputMode(env({ userAgent: IPAD_UA, platform: 'iPad' })), 'touch'));
test('a Windows touchscreen laptop (mouse + touch) is desktop', () =>
  assert.equal(inputMode(env({ maxTouchPoints: 10, userAgent: WIN_UA, platform: 'Win32', anyCoarse: true })), 'desktop'));
test('a phone/tablet with touch only is touch', () =>
  assert.equal(inputMode(env({ maxTouchPoints: 5, userAgent: 'Android', platform: 'Linux armv8l', anyCoarse: true, anyFine: false, anyHover: false })), 'touch'));
test('any-pointer: coarse alone (no fine pointer) is touch', () =>
  assert.equal(inputMode(env({ userAgent: 'x', platform: 'x', anyCoarse: true, anyFine: false, anyHover: false })), 'touch'));
