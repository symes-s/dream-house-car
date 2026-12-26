/**
 * `npm run forge`: one Level Forge run (see server/level-forge.ts). The systemd timer calls this
 * every night at 03:00; the 40-hour guard inside makes it every second night.
 *
 *   FORGE_UNTIL=2027-01-21   no runs after this date
 *   FORGE_MAX=16             stop at this many generated levels
 *   FORGE_TOKEN_CAP=60000    hard cap on tokens in one run
 *   FORGE_FAKE=1             no model: a canned valid level (to try the pipeline for free)
 *   plus the same provider env as Doodle (STUDIO_PROVIDER, the key broker token or DEEPSEEK_API_KEY)
 *   DATA_DIR                 where levels-generated.json lives (production); a gitignored .forge-dev/ otherwise
 *
 * Prints one summary line. Exit code 0 even when skipped; 1 only on a crash.
 */
import { asForgeExample } from '../src/levels/validate.ts';
import fs from 'node:fs';
import { completeText, aiEnabled, provider } from './ai.ts';
import { fakeAsk, forgePaths, runForge, type Ask } from './level-forge.ts';
import { forgeContent } from '../content/forge.ts';
import { levels } from '../content/levels.ts';

// Load .env.local for local runs (the systemd unit uses EnvironmentFile instead).
try {
  for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* no .env.local: fine */ }

const fake = process.env.FORGE_FAKE === '1';
const ask: Ask = fake ? fakeAsk() : (system, messages, maxTokens) => completeText(system, messages, maxTokens);

if (!fake && !aiEnabled()) {
  console.log(`[forge] skipped: no model configured for provider "${provider()}" (set the same env as Doodle, or FORGE_FAKE=1)`);
  process.exit(0);
}

// Two examples: a mid level, and the one that uses most mechanics. (Content, picked by name-free position.)
const examples = [levels[1], levels[3]].filter(Boolean).map(asForgeExample);
try {
  const { line } = await runForge({ now: new Date(), env: process.env, content: forgeContent, examples, ask, paths: forgePaths() });
  console.log(line);
} catch (e) {
  console.error(`[forge] crashed: ${(e as Error).message}`);
  process.exit(1);
}
