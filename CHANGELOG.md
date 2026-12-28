# What is new

## 0.1.4 (2026-12-27)

New sounds. Levels play just as before.

- **Water sounds**: the river babbles, slides whoosh, waterfalls get louder as you come near, and the giant bucket goes SPLOOSH.
- **Snack sounds**: food goes "nom nom nom". For a slurp, add `drink: true` to a snack in your `content/snacks.ts`.
- **The river gurgles** before it stops, so you can hear the dunk coming.
- You can replace any of them in `content/sounds.ts`: `splash`, `splashBig`, `munch`, `slurp`, `gurgle`, `bubbles` and `popUp`.

**To update from 0.1.2 or 0.1.3:** keep the files listed under 0.1.2 below and take everything else from this version. There is nothing new to copy into `content/`. Coming from an older version? Follow the steps under 0.1.2, and please do: it has safety fixes.

## 0.1.3 (2026-12-27)

Only the looks changed: levels play just as before.

- **Prettier lava and waterfalls**: the lava glows and bubbles, and waterfalls have foam and mist. It hurts in the same places as before.
- **Shimmering water** in the Lazy River, its slide and the Waterpark.
- **Dragon fire**: sparks before, flames in each dragon's own colour, and smoke after. A dragon who is your friend breathes hearts.
- If your own drawings replace `lava` or `dragon-fire`, they still do. `decor-waterfall` and `decor-splash` are gone: waterfalls use `fall-sheet`, `fall-streaks`, `fall-foam` and `fall-pool` now.

**To update from 0.1.2:** keep the files listed under 0.1.2 below and take everything else from this version. There is nothing new to copy into `content/`. Coming from an older version? Follow the steps under 0.1.2, and please do: it has safety fixes.

## 0.1.2 (2026-12-27)

**If your game is on the internet, please update.** In earlier versions a stranger, even without a card, could make the server crash.

### Safer
- Nothing a visitor sends stops the server any more: not a strange address, and not a download that is broken off.
- A house is saved whole or not at all. A damaged file is an error now, and is never replaced by an empty house.
- Drawings must be real pictures, and each house has 500 MB for them (`STUDIO_DRAWINGS_MB`). With no AI key, a house can write down 200 answers a day (`STUDIO_ANSWER_LIMIT`).
- In a chat with Doodle, only the child and Doodle can speak, and a message is at most 4,000 characters.
- Guessing a parent's password is limited for each visitor and each account.

### New to play with
- **The Lazy River**: a room where you float round an island in a tube. It has a long slide, a snack boat with power-ups for your next race, and a river that sometimes stops.
- **Sounds** for nearly everything, with one button that turns them all off.
- **Calm**, a switch on the Me page for less shaking and flashing.
- **Posters** of real heroes, which a grown-up can add.

### How to update
1. Keep your own `content/`, `public/drawings/`, `README.md`, `CLAUDE.md`, `src/levels.test.ts`, `okf/` and `docs/`. Take everything else from this version.
2. Copy three new files into your `content/`, or the game will not build: `posters.ts`, `snacks.ts` and `sounds.ts`.
3. Run `npm ci`, `npm test` and `npm run build`, then restart the server.
