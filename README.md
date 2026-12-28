# Dream House Car

A game your kid designs and you build together: a hand-drawn 2D platformer, a 3D house you can walk around inside, and a chat friend called Doodle who changes the game as your kid talks. It runs in a web browser and on an iPad.

![A stick figure runs through a crayon meadow, with a car hiding behind a rock](docs/screenshots/level.webp)
![The Dream House Car: a small house on wheels with a rainbow slide and a hot tub](docs/screenshots/car.webp)
![Inside the house: a room with striped wallpaper, windows and a lamp](docs/screenshots/inside.webp)

This is the starter kit: the whole game with one level and a small starter house. The rest is up to your kid.

**Everything your kid invents lives in `content/`.** Everything else is the engine and can be left alone. 

```
content/
  settings.json     the game knobs Doodle may change (start: {})
  plan.json         the room blueprint (start: one starter room)
  levels.ts         your levels (plain data, see src/level.ts); `levels` and `secretLevels`
  art.ts            your own drawings, or overrides of the built-in art
  studio.ts         what Doodle should know about YOUR game
  forge.ts          flavour for the nightly level generator
  snacks.ts         the snack boat on the Lazy River
  sounds.ts         your own noises
  posters.ts        photos of real heroes, added by a grown-up
public/drawings/    photos of real drawings (drawings.json lists them)
```

## What the engine gives you

- **Levels as data** (`src/level.ts`): ground holes, lava, clouds, walls, checkpoint flags, sparkles, signs, a shortcut, and a theme from meadow to deep jungle. Plus **movers** (moving platforms), **critters** to bop, **gems and doors**, **vines** to climb, **springs**, bridges and waterfalls, **eagles** that swoop, hidden **desert cars** to find and ride, and **dragons** as bosses to win over. Levels chain with an `exit` gate and end at the car; **secret levels** hide behind a secret entrance. Add a level = add an object.
- **The validator** (`src/levels/validate.ts`): checks every level is well formed, fair and reachable with the real jump physics. `npm test` runs it over your levels, and then a pretend player (`src/levels/easy.ts`) tries to finish each one with one jump, one flap and sloppy timing. If a person could not do it, the test says so.
- **The Level Forge** (`npm run forge`, `deploy/dreamhouse-forge.*`): a nightly job that asks the model for one new validated level, using your flavour in `content/forge.ts`. `FORGE_FAKE=1` runs it for free.
- **Doodle**, the Design Studio chat at `/studio`: asks design questions, keeps a Design Notebook, changes the game live, hints at what is coming and suggests extra fun things. DeepSeek or Claude; scripted questions with no key.
- **Playing together**: per-level live multiplayer (Colyseus); friends show up with their own look.
- **Avatars** at `/avatar`: hundreds of looks, a 3D model and a stick figure drawn from the same choice.
- **Inside the house** (3D, first person, touch or mouse): furnished rooms, **floors and a lift**, tall rooms, and the car drawn from your plan.
- **Built-in room types**: when a plan room's name matches, it is furnished for real instead of getting generic props: Arcade, Waterpark, Kids Lounge, Big Bedroom, Ice Cream Shop, Chocolate Palace, Doodle Make (a dressing room with a slow search), Couch Mobile, Lazy River (float in a tube, with a slide and a snack boat), plus the Lift and Hall. Ask Doodle for one, or rename a starter room.
- **Couch Mobile**: a 3D couch go-kart race room where the avatar drives (`/play?couch=1`, `npm run add-room -- couch-mobile`).
- **Passes and admin**: a QR pass per player, a `/admin` page for grown-ups, a camera sign-in page.
- **The grown-ups' inbox**: what Doodle cannot build lands at `/admin/requests`, sorted by a helper. Answer it and Doodle tells the kids; a yes gives a brief for `/build-request` in Claude Code.
- **A house for every family**: a public front page where scrolling drives the car (`/welcome`), invited parents make an account and print their children's cards (`/parents`), and families visit each other by invitation. You invite the families at `/admin/families`. `/privacy` says what the game keeps.
- **Sounds** with one mute button, and a **Calm** switch for less shaking and flashing.
- Works with **touch** on an iPad as well as the keyboard.

New in each version, and how to update: [CHANGELOG.md](CHANGELOG.md).

## Run it

You need [Node](https://nodejs.org) 26 or newer.

```sh
npm ci
npm run dev        # http://localhost:5173/play  (and /studio, /avatar)
```

On an iPad on the same Wi-Fi: `npm run dev:ipad`, then open `http://<your-mac-ip>:5173/play`. Open `/play?name=A` and `/play?name=B` in two windows to try multiplayer.

With no AI key, `/studio` still works using scripted question chains. To let Doodle really talk, copy `.env.local.example` to `.env.local` and add a key (see that file).

## Making it yours

1. Change `content/settings.json` and `content/levels.ts` first; that is most of the game.
2. Ask your kid to draw the car, the house, the ground. Photograph it, put it in `public/drawings/`, add a line to `drawings.json`.
3. Write what Doodle should know in `content/studio.ts` and the world for the forge in `content/forge.ts`.
4. Only then edit `src/`.

## Tests and checks

- `npm test`: unit tests (level validator, forge, avatars, floors, couch race, passes keys).
- `npx tsc --noEmit`: type-check. `npm run build`: production build into `dist/`.
- `node scripts/doodle-test.ts`: check whichever AI provider is configured (spare port, temp folder).
- `npm run check:okf`: validate the `okf/` notes bundle.

## Hosting

`npm run dev` is for your own home network: it has no sign-in, so do not put it on the internet. For that, `npm run build && npm start` serves everything on one port behind QR cards and an admin password. `deploy/` has a systemd unit, a tunnel config, a firewall file and an env template with placeholders, and `deploy/README.md` is the runbook.

You are then looking after other people's children's names and ideas. Read `/privacy` on your own site, make sure it is true for you, and check the law where you live. It is not legal advice.

## Where changes come from

This kit is copied from the engine of one family's game, so files outside `content/` may be replaced by the next version. Bug reports and ideas are welcome as issues. Please don't put a child's name, photo or drawing in one.

See `CLAUDE.md` for the design rules the game follows (kids are the designers; small and working beats big and broken). "Decision 0013" and the like in comments point to that family's own notes, which are not here.

## Licence

[MIT](LICENSE): use it, change it and share it, and keep the licence notice. The QR reader in `public/scan/` is jsQR, under its own licence (`public/scan/jsQR.LICENSE.txt`).
