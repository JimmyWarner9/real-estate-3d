# SKYLINE — 3D Real Estate Dashboard

[About the founder](PROFILE.md) · [GitHub profile](https://github.com/JimmyWarner9)

An interactive 3D real-estate portfolio dashboard with animated city, built with Three.js and Vite. Click a tower to inspect an asset, fly the camera to it, and switch between day and night.

## Features

- **Procedural 3D city**: 9×9 lot grid with generated towers, window textures, and a staggered grow-in intro.
- **Featured assets**: six listings with accent-coloured crowns, bobbing price labels, and glowing halo rings.
- **Select and fly-to**: click a building (or pick it from the list) to ease the camera to it. The selected asset gets a wireframe cage and a pulsing ring.
- **Day / Night**: sun, hemisphere light, fog, stars, and window emissive blend on one slider. Press `N` to toggle.
- **Dashboard panels**: KPI tiles with count-up animation, a portfolio value sparkline, a property list, and a detail panel with occupancy and rent bars.
- **Label occlusion**: 3D price labels fade out when they fall behind the UI panels.
- **Idle auto-orbit**: the camera slowly orbits when the user is idle. Press `R` to reset the view.
- **Low-effects mode**: add `?lowfx=1` to the URL to disable shadows and antialiasing on weak GPUs.

## Stack

- [Three.js](https://threejs.org/) 0.169 (WebGL rendering, OrbitControls, raycasting)
- [Vite](https://vitejs.dev/) 5 (dev server and build)
- Vanilla JavaScript (ES modules) and CSS. No framework.

## Live demo

https://jimmywarner9.github.io/real-estate-3d/

Deployed to GitHub Pages by `.github/workflows/pages.yml` on every push to `main`.

## Getting started

```bash
npm install
npm run dev        # dev server on http://localhost:5173
npm run build      # production build to dist/
npm run preview    # serve the production build on port 4173
```

Requires Node 18+ and a WebGL-capable browser.

## Project structure

```
index.html          Layout: top bar, left/right panels, hints, loader
src/
  main.js           Wires the scene to the UI, handles toolbar and shortcuts
  scene.js          Three.js scene: city generation, lighting, picking, camera flights, render loop
  ui.js             KPI tiles, sparkline, property list, detail panel, toast
  data.js           Mock portfolio data and formatting helpers
  style.css         Glassmorphism panels, animations, responsive layout
```

## Customising the data

All listings live in `src/data.js`. Each listing has:

| Field | Purpose |
| --- | --- |
| `id`, `name`, `address`, `type`, `status` | Identity and labels |
| `price`, `sqft`, `floors`, `year`, `beds`, `occupancy`, `yieldPct` | Metrics shown in the detail panel |
| `accent` | Hex colour for the tower crown, pin, and list swatch |
| `lot` | `[i, j]` grid cell in the city (range −4 to 4) |
| `rent` | Eight monthly rent/sqft values for the bar chart |

To connect a live feed, replace the `LISTINGS` export with a fetch from your API and keep the same shape.

## Keyboard

| Key | Action |
| --- | --- |
| `N` | Toggle day / night |
| `R` | Reset camera and clear selection |
| Drag | Orbit |
| Scroll | Zoom |
| Click tower | Select and fly to asset |

## Notes

- Portfolio data, KPI deltas, and rent series are placeholders.
- The city is generated from a fixed random seed, so the layout is the same on every load.
