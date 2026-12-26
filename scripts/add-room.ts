/**
 * Adds a built-in room to her blueprint, only if it is missing (safe to run on every deploy).
 *
 *   npm run add-room -- couch-mobile          # dev: edits content/plan.json
 *   DATA_DIR=/var/lib/dreamhouse npm run add-room -- couch-mobile   # production: edits DATA_DIR/plan.json
 *
 * Matches by id or by name, so a room she (or Doodle) already made is never duplicated or changed.
 * Erasable TypeScript, runs on Node directly.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOMS: Record<string, Record<string, unknown>> = {
  'couch-mobile': {
    id: 'couch-mobile',
    name: 'Couch Mobile',
    size: 'big',
    purpose: 'A garage where you pick a little four-wheeled couch, upgrade it, and race it like a go-kart.',
    things: ['couches with wheels', 'race tracks', 'power-ups', 'a garage to upgrade your couch'],
    trouble: '',
    next_to: [],
    her_words: '',
    floor: 1,
    // ready straight away: no "building" clock for a built-in room
    build: { status: 'ready', seconds: 0, ready: '2026-12-21T00:00:00.000Z' },
  },
  'blueprint-room': {
    id: 'blueprint-room',
    name: 'Blueprint Room',
    size: 'big',
    purpose: 'Sit at the desk and draw the house: move rooms, change their size, add new ones.',
    things: ['a drawing desk', 'a sheet of blueprint paper', 'a room box'],
    trouble: '',
    next_to: ['Couch Mobile'],
    her_words: '',
    floor: 1,
    build: { status: 'ready', seconds: 0, ready: '2026-12-24T00:00:00.000Z' },
  },
};

const id = process.argv[2];
if (!id || !ROOMS[id]) {
  console.error(`Usage: npm run add-room -- <${Object.keys(ROOMS).join('|')}>`);
  process.exit(2);
}
const file = process.env.DATA_DIR ? path.join(process.env.DATA_DIR, 'plan.json') : path.join(import.meta.dirname, '..', 'content', 'plan.json');
if (!fs.existsSync(file)) {
  console.error(`No plan at ${file} (set DATA_DIR to the production data folder).`);
  process.exit(1);
}
const plan = JSON.parse(fs.readFileSync(file, 'utf8')) as { rooms: { id?: string; name?: string }[]; box?: { id?: string; name?: string }[] };
const want = ROOMS[id];
// a room somebody put away in the room box stays there
const have = [...plan.rooms, ...(plan.box ?? [])].some((r) => r.id === id || String(r.name ?? '').toLowerCase() === String(want.name).toLowerCase());
if (have) {
  console.log(`✓ ${id} is already in ${file}, nothing to do.`);
} else {
  plan.rooms.push(want as never);
  const tmp = `${file}.tmp`;
  const was = fs.statSync(file);
  fs.writeFileSync(tmp, JSON.stringify(plan, null, 2) + '\n');
  // keep the owner and mode of the original: the rename would otherwise hand plan.json to whoever ran this
  // (root), and the service could no longer write it
  fs.chmodSync(tmp, was.mode & 0o7777);
  try { fs.chownSync(tmp, was.uid, was.gid); } catch { /* not root (a dev run): the file is already ours */ }
  fs.renameSync(tmp, file);
  console.log(`✓ added ${id} (floor ${want.floor}) to ${file}. Restart the server (systemctl restart dreamhouse) so it picks it up.`);
}
