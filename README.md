# Navigation Widget

An Apple-inspired, animated 3D turn-by-turn navigation widget built with
React, TypeScript, SVG and CSS. It runs an automated three-step demo
(right turn → continue straight → left turn) that loops, and morphs between
a 1:1 and a 4:3 composition.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the production build at http://localhost:4173
```

### Demo controls

The controls sit outside the widget so the widget's design stays untouched.

| Control | Keyboard |
| --- | --- |
| Play / Pause | `Space` |
| Restart demo | `R` |
| 1:1 ↔ 4:3 switch | `A` |
| Previous / next instruction | `←` / `→` |

The manual aspect switch locks the ratio until you restart the demo.
Add `?debug` to the URL to expose the engine as `window.__nav` for testing.

## Deploy to GitHub Pages

The build uses a relative base path (`base: './'` in `vite.config.ts`), so it
works under any repository name, a user or organization page, or a custom
domain. You don't need to edit any paths.

1. Create a repository on GitHub, for example `nav-widget`.
2. Push this project to its `main` branch:
   ```bash
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
3. On GitHub, open **Settings → Pages**. Under **Build and deployment → Source**,
   choose **GitHub Actions**.
4. The workflow in `.github/workflows/deploy.yml` runs on every push to `main`
   (or manually from the **Actions** tab). It builds the site and publishes `dist/`.
5. When it finishes, the site is live at `https://<user>.github.io/<repo>/`.
   The URL is also shown in the workflow run's **deploy** step.

If you ever need an absolute base path, build with
`BASE_PATH=/<repo>/ npm run build`.

## How it works

```
src/
  config/navigation.ts      states, choreography, easing, springs, geometry
  engine/
    NavEngine.ts            single requestAnimationFrame loop; writes to DOM/SVG
    timeline.ts             deterministic loop timeline (pure function of time)
    geometry.ts             ground-plane perspective camera, arrow + marker shapes
    easing.ts               cubic-bezier easing and a damped spring
  components/
    NavigationWidget        card container
    NavigationHeader        arrow + distance + street
    DirectionIndicator      morphing turn arrow (one glyph, bend angle animated)
    DistanceDisplay         distance with blur-to-sharp transition (BlurText)
    RoadVisualization       perspective lane markings
    GlowingRoute            layered orange route: spill, glow, core, shimmer, tail
    NavigationMarker        luminous rounded-triangle marker
    DemoControls            play/pause, restart, aspect switch
```

- **Perspective road.** A small pinhole camera projects a ground plane into SVG
  paths: `x = vanishX + X·F/Z`, `y = horizonY + F/Z`. Lanes and the route are
  filled ribbons offset along the true normal of the road curve, so they taper
  with distance and stay parallel through bends. Curvature is one number
  (`-1` left … `1` right) that the timeline animates.
- **Glow.** The route is drawn as four stacked layers. Each one is its own SVG,
  so CSS `blur()` and the slow opacity "breathing" don't force each other to
  repaint.
- **Arrow.** One path, built from the turn angle θ and driven by a damped
  spring, so the glyph bends from right to straight to left without swapping
  icons.
- **Text.** The outgoing value blurs and fades in place while the incoming one
  resolves from blurred to sharp on the same baseline (`BlurText`).
- **Aspect ratio.** The card keeps its height and animates its width. Content
  is laid out in reference units (`--u` = card height / 452), so nothing
  stretches. The header moves from centred (1:1) to left-aligned beside the
  arrow (4:3), and the camera re-projects to show more lanes.
- **Rendering.** React renders only when an instruction changes. Everything
  continuous is written directly by the engine, which skips work when a value
  hasn't changed.
- **Continuous travel.** An odometer advances every frame. World-space light
  glints ride along the lane lines and warm pulses run down the route into the
  marker, so they grow and speed up as they approach, like real road
  markings. A barely perceptible lateral camera sway, plus a drift toward the
  turn, gives true parallax: near ground shifts more than far ground.
- **Marker as the vehicle.** The marker sits on the route at its ground
  position. It floats a few units above the road, surges gently forward and
  back (its scale follows the perspective), and turns toward the curve ahead
  with a soft spring and a slight 3D yaw. A warm light pool on the road beneath
  it keeps it anchored, and the pool brightens as the marker settles lower.
- **Reflective environment.** Soft grey rays lie on the ground in the same
  perspective as the road and bend with it. Narrow silver highlights hug the
  lane edges, and a slow haze drifts around the vanishing point. All of it is
  neutral grey and kept well below the route's glow.
- **Performance.** Blurred layers use SVG filters, so they're rasterised once
  and then only moved or faded by the compositor. Only the crisp layers are
  redrawn each frame.
- **Reduced motion.** With `prefers-reduced-motion`, travel, float, sway,
  breathing and the text blur are turned off, and text changes become plain fades.

### Tuning

Everything lives in `src/config/navigation.ts`: the state content
(`NAV_STATES`), hold durations (`DEMO.holds`), per-transition choreography
(`DEMO.transitions`), easing curves, the arrow spring, the ambient motion
(`MOTION`: speed, glints, pulses, camera sway, marker float and heading, rays),
and all geometry measured from the reference.
