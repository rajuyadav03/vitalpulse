# Pictures

Every picture in VitalPulse is made by code in this folder. There are no stock photos and nothing to license.

```bash
npx electron tools/pictures icons      # the app icon and the icons near the clock
npx electron tools/pictures scenery    # the mountain lake, for four times of day (about 2 minutes)
npx electron tools/pictures stills     # the small scenery and the still stretches (run "npm run dev:renderer" first)
```

| File | What it does |
|---|---|
| `scenery.glsl` | The mountains, forest, fog and water. For every point, the graphics card follows a ray of light. |
| `scenery.js` | The light of dawn, day, dusk and night, and the pines in front |
| `icons.js` | The icon in every size |
| `ico.js` | Writes the Windows icon file |

The moving sky, northern lights, water and the person who shows the stretches are drawn live in the app: see `renderer/src/scene` and `renderer/src/figure`.
