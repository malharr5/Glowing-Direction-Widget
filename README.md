# Navigation Widget

An Apple-inspired, animated 3D turn-by-turn navigation widget, built with React,
TypeScript, SVG and CSS. It's sized as an iOS Home Screen large widget
(364 × 382 pt). A vehicle drives a looping route through a small street grid:
it approaches and takes a right turn, continues straight, then takes a left
turn, and the instruction panel updates along the way.

**[Live demo](https://malharr5.github.io/Glowing-Direction-Widget/)**

<p align="center">
  <img src="docs/preview.gif" alt="Animated preview: the marker drives along a glowing orange route, turns right at a junction, continues straight, then turns left" width="320">
</p>

![The three instructions: approaching a right turn, taking it, continuing straight, and turning left](docs/states.png)

## Features

- **A real street network.** City blocks with rounded kerbs, building lines,
  cross streets, a T-junction and a diagonal street merging in, all in true
  3D perspective.
- **Real turns.** The road, kerbs, glow and route turn together at each
  junction, because a vehicle actually drives the route and a chase camera
  follows it.
- **Layered orange light.** A wide spill, a soft glow, a bright core and a
  centre highlight, with warm pulses travelling toward the marker.
- **Luminous navigation marker.** It leans into turns, floats very slightly,
  and sits on a warm pool of light that anchors it to the road.
- **Apple-style transitions.** Distance, direction label and street name change
  with a blur-to-sharp effect, and the arrow bends between right, straight and
  left on a spring.
- **Fixed iOS widget proportions.** It's 364 × 382 pt with iOS-style corners,
  and it scales to any screen without distortion.
- **Smooth and light.** One `requestAnimationFrame` loop drives everything,
  React doesn't re-render per frame, it targets 60 fps, and it respects
  `prefers-reduced-motion`.
- **Configurable.** Instructions, timing, speeds, street layout and motion all
  live in one config file.

## Tech stack

- [React 19](https://react.dev) and [TypeScript](https://www.typescriptlang.org)
- [Vite](https://vite.dev) for the dev server and build
- SVG and CSS Modules for every visual (no images, no canvas, no animation library)
- [oxlint](https://oxc.rs) for linting
- GitHub Actions and GitHub Pages for deployment

## Run locally

Requires Node.js 20 or newer (`.nvmrc` pins 22).

```bash
git clone https://github.com/malharr5/Glowing-Direction-Widget.git
cd Glowing-Direction-Widget
npm ci
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm run build      # type-check + production build in dist/
npm run preview    # serve the production build at http://localhost:4173
npm run lint       # lint with oxlint
```

### Demo controls

The controls sit outside the widget, so the widget's design stays untouched.

| Control | Keyboard |
| --- | --- |
| Play / Pause | `Space` |
| Restart demo | `R` |
| Previous / next instruction | `←` / `→` |

Add `?debug` to the URL to expose the engine as `window.__nav` for testing.

## Deploy your own copy to GitHub Pages

The build uses a relative base path (`base: './'` in `vite.config.ts`), so it
works under any repository name, a user or organization page, or a custom
domain. You don't need to edit any paths.

1. Fork this repository on GitHub. Or create an empty repository and push
   this project to its `main` branch:
   ```bash
   git remote add origin https://github.com/<user>/<repo>.git
   git push -u origin main
   ```
2. The repository must be public, unless your GitHub plan includes Pages for
   private repositories.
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
  config/navigation.ts      instructions, widget size, street grid, driving, motion, geometry
  engine/
    NavEngine.ts            single requestAnimationFrame loop; writes to DOM/SVG
    route.ts                the route (straights + turn arcs) and the city blocks
    geometry.ts             chase camera + perspective projection, arrow and marker shapes
    easing.ts               cubic-bezier easing and a damped spring
  components/
    NavigationWidget        fixed-size widget container
    NavigationHeader        instruction panel: arrow, direction label, distance, street
    DirectionIndicator      morphing turn arrow (one glyph, bend angle animated)
    DistanceDisplay         distance with blur-to-sharp transition (BlurText)
    RoadVisualization       street environment: blocks, kerbs, building lines, reflections
    GlowingRoute            layered orange route: spill, light pool, glow, core, pulses, tail
    NavigationMarker        luminous navigation arrowhead
    DemoControls            play/pause, restart
```

- **Street network.** The world is a repeating grid of city blocks. Each
  block is a polygon with rounded kerb corners and an inset building line.
  The kerbs sit at ±0.26 and the building lines at ±0.6, matching the two
  pairs of lines in the original reference. The grid includes cross streets,
  a T-junction, and a diagonal street that merges into the main road.
- **Real turns.** The vehicle drives a route of straights and 90° arcs
  through the junctions: north, right turn, east, left turn, and repeat. A
  chase camera follows it, looking along a chord through the vehicle so it
  rotates into each turn smoothly. Kerbs, side streets, glow and route all go
  through the same projection (`x = vanishX + X·F/Z`, `y = horizonY + F/Z`),
  so the whole environment turns together. The loop is seamless because the
  grid repeats.
- **Instructions follow the drive.** RIGHT is shown while approaching and
  taking the right turn. STRAIGHT is shown after it, and LEFT as the next
  junction comes up. The number, label, street and arrow update in a short
  stagger.
- **Marker as the vehicle.** The marker rides on the route, faces the road's
  direction relative to the camera (so it leans into turns), floats very
  slightly, and sits on a warm light pool that keeps it anchored to the road.
- **Glow.** The route is drawn as a light spill, a soft glow, a bright core
  and a centre highlight, with warm pulses travelling toward the marker.
- **Performance.** Blurred layers use SVG filters, and they're only
  re-rasterised when their projected shape actually changes (on straights it
  doesn't). Camera sway on those layers is a compositor-only translate. React
  renders only when an instruction changes.
- **Reduced motion.** With `prefers-reduced-motion`, the float, sway, pulses,
  breathing and text blur are turned off, and text changes become plain fades.
  The drive itself continues, because it's the content of the demo.

### Tuning

Everything lives in `src/config/navigation.ts`: the instruction content
(`NAV_STATES`), widget size (`WIDGET`), the grid and turn radius (`CITY`),
speeds, camera chase, the header stagger and pulses (`DRIVE`), the ambient
motion (`MOTION`), and the geometry measured from the reference.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup,
checks and the design and performance rules.

## License

[MIT](LICENSE). All runtime dependencies (React, React DOM) are MIT. The build
tools are MIT, Apache-2.0, ISC, BSD-3-Clause and, for the CSS minifier
LightningCSS, MPL-2.0. None of them are bundled into the published site
except React.

The widget uses the platform's system font (SF Pro on Apple devices). No font
files are included. This is an independent design study inspired by Apple's
interface style. It isn't affiliated with or endorsed by Apple Inc.
