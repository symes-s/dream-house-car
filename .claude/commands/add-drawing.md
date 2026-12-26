---
description: Turn a photo of a kid's drawing into game art (replaces a placeholder, or adds something new).
argument-hint: "<path to photo> [what it is: car | player | sparkle | new thing]"
---

Photo and what it should become: $ARGUMENTS

1. **Look at the photo** (Read it) and tell the grown-up what you see in the drawing, specifically and warmly ("I love the three rockets and the rainbow hot tub!").
2. Copy it into `public/drawings/` with a simple name including the artist's first name and the date (e.g. `car-sam-2026-01-07.jpg`). If it's large, crop it to the drawing and resize to ~1200px on its long side with `sips` (macOS) or ImageMagick, e.g. `sips -Z 1200 in.jpg --out public/drawings/car.jpg`. Crop away table or background around the paper.
3. Register it in `public/drawings/drawings.json`:
   - Replace built-in art by key: `car`, `player0`, `player1`, `sparkle`, `platform`, `ground`, `sun`, `flame`.
   - If the paper looks grey in the photo, use `{ "file": "car.jpg", "whiteCutoff": 180 }` (lower = removes more background).
   - For a **new** thing (a pet, a new vehicle), add the key and then place it in `src/scenes/PlayScene.ts`.
4. Check it in the browser (Playwright if available): background removed, not too faint, right size. Adjust `whiteCutoff` if needed.
5. Note it in `okf/log.md`.
6. **Friends' drawings are welcome.** Credit the artist by first name in the filename. If several friends drew cars, keep them all: a "pick your car" screen is a great next idea.
