/**
 * Every family has a house of its own (decision 0028). One server looks after all of them: whatever a request reads or
 * writes goes in the folder of the house it runs in, and stays in that house through every await and timer.
 *
 *   home                  the first house: DATA_DIR itself, as it always was
 *   12 hex characters     another family's: DATA_DIR/houses/<id>/
 *
 * The server decides the house from the player's card, never from anything the browser says.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';

export const HOME = 'home';
const now = new AsyncLocalStorage<string>();
const isId = (id: string) => id === HOME || /^[a-f0-9]{12}$/.test(id);

export const houseId = () => now.getStore() ?? HOME;

export function inHouse<T>(id: string, run: () => T): T {
  if (!isId(id)) throw new Error('not a house');
  return now.run(id, run);
}

const others = () => path.join(process.env.DATA_DIR || path.join(process.cwd(), '.forge-dev'), 'houses');

/** The folder of the house we are in. Undefined only for the first house in dev: its files are in the repo. */
export function houseDir(): string | undefined {
  const id = houseId();
  return id === HOME ? process.env.DATA_DIR : path.join(others(), id);
}

/** A new family's house: a few rooms to start with (content/new-house.json), and nothing of anybody else's. */
export function makeHouse(id: string) {
  if (id === HOME || !isId(id)) throw new Error('not a new house');
  const dir = path.join(others(), id);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(path.join(dir, 'plan.json'))) fs.copyFileSync(path.join(process.cwd(), 'content/new-house.json'), path.join(dir, 'plan.json'));
}

/** Gone for good, with every drawing and chat in it. Never the first house. */
export function removeHouse(id: string) {
  if (id === HOME || !isId(id)) throw new Error('not a house that can go');
  fs.rmSync(path.join(others(), id), { recursive: true, force: true });
}

/** Every house with a folder, the first one first. */
export function houseIds(): string[] {
  try { return [HOME, ...fs.readdirSync(others()).filter((n) => n !== HOME && isId(n)).sort()]; } catch { return [HOME]; }
}
