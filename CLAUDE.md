# Dream House Car

A hand-drawn 2D platformer with a first-person 3D "inside the house" mode, made to be designed by kids and built by grown-ups. **The kids are the designers, and no single player is in charge:** decisions about a shared Dream House Car are negotiated between them.

## Targets
Web browser **and iPad** (Safari, landscape, "Add to Home Screen" → full-screen web app). Every feature must work with **touch** as well as the keyboard. Keep touch targets big (≥ 80px), and don't use hover-only UI.

## Stack
Vite + TypeScript, Phaser 3 (Arcade physics) for 2D, three.js for 3D, rough.js for the crayon look. No frameworks beyond these without a decision record in `design/decisions/`.

- `src/game-config.ts`: **the knobs file.** Most "make it more X!" requests start here.
- `src/art/`: procedural rough.js drawings (placeholders for your kid's real drawings).
- `src/scenes/BootScene.ts`: draws textures, then swaps in your kid's drawings from `public/drawings/drawings.json`.
- `src/scenes/PlayScene.ts`: the platformer, driving and flying, and touch buttons.
- `content/` is the seam: **everything that is yours lives here, and the engine never edits it except through the Studio's tools.** `settings.json` (Studio choices layered over `game-config.ts`; the kids' decisions, don't overwrite without asking), `plan.json` (room-by-room blueprint written by Doodle's `plan_room` tool; also theirs), `levels.ts` (`levels` and `secretLevels`: "add a level" happens here), `art.ts` and `public/drawings/` (your kid's art), `studio.ts` (what Doodle should know about your game), `forge.ts` (flavour for the nightly level generator), `snacks.ts` (the snack boat on the Lazy River), `sounds.ts` (your own noises), `posters.ts` (photos of real heroes, added by a grown-up). Engine code imports these as `@content/*`.
- **Levels are data** (`src/level.ts`): ground gaps, lava, clouds, walls, checkpoint flags, sparkles, the car, the sky and candy planet, a `shortcut`, signs, plus **movers** (moving platforms), **critters**, **gems and doors**, **vines**, **springs**, **bridges**, waterfalls, a `theme` (0 meadow to 1 deep jungle), an `exit` gate between levels, and **secret levels** (`secretEntrance` + `secretLevels`, leaving with `exit: { to: 'car' }`). Art in `src/art/jungle.ts`; pure logic in `src/paths.ts`, `gems.ts`, `progress.ts`, `theme.ts`, `physics.ts`. The car only exists on the last level. `?level=N` jumps to a level.
- **Level validator** (`src/levels/validate.ts`, tested): shape, fairness and jump-reachability checks using the real physics numbers. `npm test` runs it over `content/levels.ts`.
- **Level Forge** (`server/level-forge.ts`, `server/forge-cli.ts`, `npm run forge`; `FORGE_FAKE=1` is a free dry run): a nightly job that asks the model for one new validated level and writes only `levels-generated.json` (in `DATA_DIR`). Your flavour is `content/forge.ts`. Served at `/api/levels/extra`, shown on a signpost beside the car (`src/extra-levels.ts`, `src/adventure-panel.ts`). Deploy: `deploy/dreamhouse-forge.{service,timer}`. Doodle's `save_level_idea` tool feeds it.
- **Doodle** (the Design Studio chat at `/studio`: `studio.html`, `src/studio/`, `server/studio.ts`, `server/ai.ts`): asks design questions, saves ideas to a Design Notebook, changes the game live with tools (`change_game_setting`, `plan_room`, `save_level_idea`...), and hints at what is coming and suggests extra fun stuff. Works with DeepSeek or Claude (through a key broker); with no key it falls back to scripted question chains.
- **Avatars**: `src/avatar/avatar.ts` (one look per player), `src/avatar/catalog.ts` (hundreds of generated looks, shared with the server), `src/art/avatar2d.ts` (stick figure), `src/avatar/avatar3d.ts` (3D model), page at `/avatar`. A new choice must be drawn in BOTH 2D and 3D. The avatar is also the driver in Couch Mobile.
- **Inside the house (3D)**: `src/three/Inside3D.ts` (first-person; pointer lock on desktop, two-thumb touch on iPad), furnished rooms in `src/three/rooms/` (matched by room name in `rooms/index.ts`; any other room gets generic labelled props), **floors and the lift** (`src/three/floors.ts` layout shared with the server, `rooms/lift.ts`, `walls.ts`), tall rooms (`Room.height`), the outside car drawn from the plan (`src/art/car-model.ts`, `car.ts`).
- **Couch Mobile** (a 3D couch go-kart race room): `src/three/couch/` (pure rules and data, tested; `play.ts`, `models.ts`, `scene.ts` draw it), room `src/three/rooms/couch-mobile.ts`, dev URL `/play?couch=1`; `npm run add-room -- couch-mobile` adds the room to a plan. The race state is serialisable and fixed-tick so online players can take AI seats.
- **Playing together** (Colyseus): `src/net/schema.ts` (shared live state), `src/net/multiplayer.ts` (game side), `server/car-room.ts` (one room per shared car; per-level keys in `src/net/keys.ts`), `server/game-server.ts` (mounted under `/colyseus`).
- **The grown-ups' inbox**: `server/requests.ts` (the list, the helper, the brief), `server/admin-inbox.ts` (`/admin/requests`), `.claude/commands/build-request.md`. The server never changes code.
- **Passes and admin**: every player gets their own pass (a QR card); `server/passes.ts`, the grown-ups' page at `/admin` (`server/admin.ts`, needs `ADMIN_PASSWORD`), cards as PDFs (`server/pdf.ts`), the sign-in camera page `/scan` (`public/scan/`, vendored jsQR).
- **Families**: `server/house.ts` (which house a request runs in; always find a file through `houseDir()`, never `DATA_DIR`, or one family sees another's things), `server/parents.ts` (accounts, one-time links, visits), `server/parent-pages.ts`, `server/site.ts` (front page, `/privacy`: change it whenever the game keeps or sends something new), `server/admin-families.ts`. `public/site/car.webp` is a picture of this repo's starter house.
- **Safety**: `server/safety.test.ts` attacks the real server. Save a house's files with `writeJson` and read them with `readJson` (a broken file is an error, never an empty house), clean and shorten whatever a browser sends before it reaches the AI or the disk, and send files with `pipeline`, not `.pipe`.
- **Sound and calm**: `src/sound/sound.ts` is the only sound maker (one mute for everything), `src/sound/moments.ts` says what each moment sounds like. Any new shake or flash must check `calm.on()` (`src/calm.ts`). Anything with running water calls `sound.water(loud, rush)` every frame; it fades by itself. `gurgle` and `bubbles` are timed to `STOP` in `src/three/river-stop.ts`, and a test checks that.
- **Water, lava and dragon fire** (looks only): lava and waterfalls are `src/art/liquids.ts` (pictures) and `src/scenes/liquids.ts` (movement), with hit boxes in `src/level.ts`. All water in the house is `makeWater` in `src/three/water.ts`. Dragon fire is `src/art/fire.ts` and `src/scenes/dragon-fire.ts`; its shape (`flameAt`, `flamesOut` in `src/creatures.ts`) must match `fireBox`, and a test checks that.
- **Fair levels**: `src/levels/walk.ts` finds places with no way out; `src/levels/easy.ts` plays like a person. If a real player gets stuck, make that spot a test first.
- `server/main.ts`: production server (a small Linux box behind a tunnel, pass gate); `deploy/` has the systemd units, firewall and tunnel templates (placeholders to fill in) and a runbook. `tools/dev-plugin.ts` makes `npm run dev` serve the same routes (no gate). Server code runs on Node 26 directly, so use `.ts` import extensions and erasable TypeScript only (no enums or parameter properties) in `server/` and in anything it imports. Claude credentials go through a key broker (a broker token in `.env.local`). Never put a raw Claude token in this repo.

## Commands
- `npm run dev`: desktop dev server, multiplayer included (open `/play?name=A` and `/play?name=B` in two windows to test). `npm run dev:ipad` serves on the LAN so the iPad can open `http://<mac-ip>:5173/play`. Restart it after changing `server/`.
- `npm run build && npm start`: run the production server locally (needs the env vars in `deploy/env.example`).
- `npm test`: node:test over `src/` and `server/` (rules, validator, forge, avatars, floors, couch race). Add one when you add logic.
- `npx tsc --noEmit`: type-check. `npm run build`: production build into `dist/`.
- `npm run check:okf`: validate the `okf/` knowledge bundle.
- `npm run add-room -- <room>`, `npm run forge`: see above.
- In dev, `window.game` (game) and `window.turntable` (avatar page) are exposed for debugging in the browser console.

## Engine or your own game?
**Upgrades to the game belong in the engine; a family's own game is for local customisation.**
- **Engine**: new mechanics, rooms and mini-games, art style, controls, the Studio and Doodle, multiplayer, fixes. Couch Mobile is engine on purpose.
- **Your game only** (`content/`, `public/drawings/`): how many levels and what is in them, the layout of the house, names, colours, drawings.
- **Something one player adds** could be either. If other families would enjoy it, it is engine; if not, keep it in `content/`.

## What is yours
- Yours: `content/`, `public/drawings/`, `README.md`, `CLAUDE.md`, `src/levels.test.ts`, `okf/`, `docs/`. Start there; a new version of the kit does not touch them.
- Everything else is the engine. You can change it, but a new version of the kit may overwrite it.
- Comments like "decision 0013" point at notes kept with the original game, not here.

## Working with a child
- Use `/kid-session` to run a design session and `/add-drawing` to turn their drawings into art.
- Every session ends with something visible and playable. Small and working beats big and broken.
- Messages to the family should be read-aloud friendly: short, warm, no jargon.
- Keep it original. No characters, names or art from TV shows, films or other games. Your kid's own designs are the point.
- Suggest mechanics from popular, successful games (checkpoints, power-ups, secret areas, crafting, boss challenges...). Borrow the mechanic, never another game's characters, names, or art.
- Challenge is good. Real adversity (danger, hard jumps, things that break) with lots of save/spawn points and unlimited retries, so nobody is ever stuck for good. Overcoming it is part of the reward.

## Knowledge

Ideas, decisions and the log of what you built live in `okf/` (`npm run check:okf` checks it).
