# Sun & Shadow Viewer

See where the sun shines and where shadows fall on a 3D model of a house and garden, for any place, date and time. Made for checking a house that hasn't been built yet.

## Use it

Open `docs/index.html` in a browser (Chrome, Edge or Firefox). No install or internet connection is needed: everything is in that one file.

- **Floating panel** (drag it by its title, collapse it with `–`): location, date and time.
- **Location**: a dropdown of sites. Each site couples coordinates, time zone and its model; they are defined in `src/sites.js`.
- **Jump to…**: shortest day, longest day, both equinoxes, now; and sunrise, 09:00, 12:00, 15:00, 18:00, sunset.
- **Timelapse**: the slider scrubs through the day; ▶ animates from sunrise to sunset.
- **⚙ Model** (bottom right): *Open .obj…* or drag an `.obj` file onto the window, rotate the model, or *Reload site model*. ⟲ resets the camera.
- Mouse: left-drag to orbit, right-drag to pan, scroll to zoom.

## Model format

Plain-text Wavefront **OBJ** with these conventions:

| | |
|---|---|
| Units | metres |
| Up | +Y (ground at y = 0) |
| North | −Z |
| East | +X |

If a model's north is off, use *Model rotation* in the panel. See [MODEL-GUIDE.md](MODEL-GUIDE.md) for how to get Claude to make a model of your house.

## Develop

```
npm install
npm run build   # src/ -> docs/index.html (single self-contained file)
```

- `src/sun.js` – sun position (NOAA algorithm), sunrise/sunset, time-zone handling
- `src/sites.js` – the list of locations and their models
- `src/main.js` – Three.js scene, UI and timelapse
- `src/index.html` – page and panel layout
- `tools/make_sample.py` – generates `src/sample-house.obj`

The built site lives in `docs/`, so it can be served by GitHub Pages (Settings → Pages → branch `main`, folder `/docs`).
