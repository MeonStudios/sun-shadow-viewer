# Sun & Shadow Viewer

See where the sun shines and where shadows fall on a 3D model of a house and garden, for any place, date and time. Made for checking a house that hasn't been built yet.

## Use it

Open `docs/index.html` in a browser (Chrome, Edge or Firefox). No install or internet connection is needed: everything is in that one file.

- **Floating panel** (drag it by its title, click the title to collapse it): date, *Today*, season buttons (shortest day, equinoxes, longest day), play/pause, the time and the day slider.
- **Time**: drag the slider (sunrise to sunset), use the arrow keys (5 min) or PageUp/PageDown (15 min), or click the time and type e.g. `14:30`. *Sunrise* / *Sunset* below the slider jump to those moments.
- **Timelapse**: ▶ plays the day in a loop; choose Slow, Normal or Fast.
- **Location**: shown as a dropdown once there is more than one site.
- Mouse: left-drag to orbit, right-drag to pan, scroll to zoom. *Reset view* (bottom right) brings the camera back.

## Model format

Plain-text Wavefront **OBJ** with these conventions:

| | |
|---|---|
| Units | metres |
| Up | +Y (ground at y = 0; the model may include its own ground surface) |
| North | −Z |
| East | +X |

### Adding a model / location

Put the `.obj` file in `models/` and rebuild. Each site couples a location with a model and is listed in `models/sites.json`:

```json
{ "name": "Our new house", "model": "our-house.obj", "lat": 51.9914097, "lon": 5.126387, "timeZone": "Europe/Amsterdam", "rotation": 0 }
```

`rotation` is in degrees clockwise, for a model whose north is off. Optional `"focus": { "x": 0, "z": 0, "radius": 22, "viewFrom": 327 }` opens the view zoomed in on a point of the model (metres), seen from a compass bearing. Colours come from the model's `.mtl` file when it has one (put it next to the `.obj`); see-through materials (`d` below 1) don't cast shadows. Without an `.mtl`, buildings are grey. An `.obj` in `models/` that isn't listed is added automatically with the first site's location. See [MODEL-GUIDE.md](MODEL-GUIDE.md) for how to get Claude to make a model of your house.

## Develop

```
npm install
npm run build   # src/ + models/ -> docs/index.html (single self-contained file)
```

- `src/sun.js` – sun position (NOAA algorithm), sunrise/sunset, time-zone handling
- `models/` – the `.obj` models and `sites.json`
- `src/style.css` – panel styling
- `src/main.js` – Three.js scene, UI and timelapse
- `src/index.html` – page and panel layout
- `tools/make_sample.py` – generates `models/sample-house.obj` (`python3 tools/make_sample.py models/sample-house.obj`)
- `tools/screenshot.sh` – headless Chrome screenshot of the built page

The built site lives in `docs/`, so it can be served by GitHub Pages (Settings → Pages → branch `main`, folder `/docs`).
