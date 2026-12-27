import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { scanPage } from './passes.ts';

/** Hold a card up to the real scan.js with a pretend camera; returns where the page goes, or what it says. */
async function hold(card: string, sites: (string | undefined)[], origin = 'https://new.example') {
  const known = /data-sites="([^"]*)"/.exec(scanPage(sites))![1];
  const el = (): any => ({ addEventListener() {}, play: async () => {}, videoWidth: 64, videoHeight: 64, getContext: () => ({ drawImage() {} }) });
  const msg = { textContent: '', getAttribute: () => known }, location = { origin, href: `${origin}/scan` };
  const els: Record<string, any> = { v: el(), msg, start: el() };
  class BarcodeDetector { async detect() { return [{ rawValue: card }]; } }
  let looks = 0;
  const box: any = {
    document: { getElementById: (id: string) => els[id], createElement: el }, location, URL, encodeURIComponent, BarcodeDetector,
    navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } }, setTimeout: (f: () => void) => { if (looks++ < 2) setImmediate(f); },
  };
  box.window = box;
  vm.runInNewContext(fs.readFileSync('public/scan/scan.js', 'utf8'), box);
  await new Promise((r) => setTimeout(r, 30));
  return location.href.endsWith('/scan') ? msg.textContent : location.href;
}

test('a card for any of the game\'s addresses works, and its code stays on the site we are on', async () => {
  const sites = ['https://new.example', 'https://old.example, nonsense'];
  assert.equal(await hold('https://new.example/join?code=AB-12', sites), '/join?code=AB-12');
  assert.equal(await hold('https://old.example/join?code=AB-12', sites), '/join?code=AB-12');
  assert.equal(await hold('https://new.example/join?code=AB-12', [undefined]), '/join?code=AB-12', 'its own address always counts');
});

test('other QR codes are refused', async () => {
  for (const card of ['https://else.example/join?code=AB-12', 'http://old.example/join?code=AB-12', 'https://old.example/other?code=AB-12', 'hello'])
    assert.match(await hold(card, ['https://old.example']), /not a Dream House Car card/, card);
});
