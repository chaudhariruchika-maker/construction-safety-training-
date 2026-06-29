# Three.js Revit/GLB Viewer Starter

This repo has three front ends (everything resolves under **`E:\G-Model`** — active paths use **`/public/props`** + **`/public/config`** only):

1. **Minimal GLB viewer (default)** — Vite + Three.js at `/` (`src/glb-viewer.js`): OrbitControls, URL picker, optional `MODEL_URL`.
2. **Construction hazards (current)** — [`construction-site.html`](./construction-site.html): load GLB → derive zone from bounds → load `/config/props-catalog.json` → place hazards + procedural ceiling damage. Props catalog expects meshes under **`/props/`**; populate via **`scripts/sync-props-from-reference.ps1`** (copies from the legacy game props folder **once**, read-only reference).
3. **Legacy construction viewer** — [`construction.html`](./construction.html) (`app.js`, IFC/player-centric prototype retained only as archive UI).

Full viewer features:

- Player-follow camera with mouse look and WASD movement
- Orbit review mode toggle (`O`)
- Basic lights, ground/grid, status text, and resize handling

## Quick start (recommended — port 8080)

From `E:\G-Model` (or this folder):

1. `npm install`
2. **Dev server:** `npm run dev` — opens **http://127.0.0.1:8080/** (Vite; fails if port 8080 is already in use because `strictPort` is enabled).
3. **Preview production build:** `npm run build` then `npm run preview` (also uses port 8080).

Minimal viewer:

- Load `./model-light.glb` by default if present.
- Override with query string: `http://127.0.0.1:8080/?MODEL_URL=./model-light.glb` (encode absolute URLs).
- Use **Load URL** or choose a **`.glb` file** from disk. Remote URLs require CORS (or a proxy).

Construction hazards (recommended):

- **http://127.0.0.1:8080/construction-site.html**

Legacy prototype:

- **http://127.0.0.1:8080/construction.html**

### Share with students (same classroom / same Wi‑Fi)

1. `npm run dev:share` (listens on all network interfaces, not only localhost).
2. `.\scripts\share-training-link.ps1` — prints the link to send, e.g. `http://192.168.x.x:8080/construction.html`.
3. Students open that URL in **Chrome** or **Edge** — full game, model, hazards, score, and **Student questionnaire** button work.

**Student questionnaire → Excel:** responses go to [Google Form](https://docs.google.com/forms/d/1EijZ8b7L_bgk-9AOOESiEKOKo1sUq5Wp9yaVwNOQTOU/viewform). In the form editor: **Responses → Link to Sheets** (creates a spreadsheet). Download as Excel: **File → Download → Microsoft Excel (.xlsx)**.

**Share outside your Wi‑Fi (anywhere in the world):** deploy to **Netlify** or **Render**:

### Netlify (drag-drop or Git)

1. Push repo to GitHub (include `model-light.glb` and `player_worker_orange_vest.glb` in repo root).
2. [Netlify](https://app.netlify.com/) → **Add new site** → import Git or drag-drop `dist/` after `npm run build:netlify`.
3. Share **`https://YOUR-SITE.netlify.app/construction.html`**

### Render (Git auto-deploy)

1. Push repo to GitHub (same GLB files in root).
2. [Render](https://dashboard.render.com/) → **New +** → **Static Site** → connect **Game** repo.
3. Render reads `render.yaml` automatically, or set manually:
   - **Build command:** `npm install && npm run build:netlify`
   - **Publish directory:** `dist`
4. Share **`https://YOUR-SERVICE.onrender.com/construction.html`**

Legacy static + backend (no Vite):

- `.\start-local.ps1` — Python static server on 8080 + optional FastAPI on 8001. For the **minimal** viewer with hot reload, prefer `npm run dev` instead.

Manual option:

- Static files only: `py -m http.server 8080` (no Vite bundling for `/src/glb-viewer.js`; use `npm run dev` for the minimal viewer).
- Backend API only: `py -m uvicorn backend.main:app --host 127.0.0.1 --port 8001`

### Optional: GLBs from `construction_safety_game`

If you maintain models under `E:\game\construction_safety_game`, you can **copy** (do not symlink unless you know your tooling) GLBs into this folder or reference them with `MODEL_URL` only after they are visible to the dev server (for example copy into `E:\G-Model` or `public/`). Example sources that often exist on disk:

- `E:\game\construction_safety_game\web\public\site_model.glb`
- `E:\game\construction_safety_game\web\public\udayproject2.glb`
- `E:\game\construction_safety_game\web\public\worker_player.glb`

Adjust paths to match your install; only copy assets you have rights to use.

For the full viewer, defaults remain in `app.js` (`MODEL_PATH`, `PLAYER_PATH`, etc.).

## Controls

- Default player-follow mode: camera stays behind the worker
- Move mouse to rotate the worker/view, no pointer-lock button needed
- `W/A/S/D` moves the worker on level 1
- Scroll wheel zooms camera closer/farther from the worker
- Worker character loads separately, is scaled to about 1.75 m, and is snapped onto the level 1 surface
- `O` toggles Orbit Review mode for manual inspection

## Make a lighter IFC first (optional but recommended)

Keep only walls, windows, doors, slabs/floors, stairs, railings, and ceiling/floor coverings:

`python filter_ifc_categories.py udayproject2.ifc udayproject2-light.ifc`
