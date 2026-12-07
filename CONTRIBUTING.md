# Contributing

Thanks for your interest in improving the navigation widget! Bug reports, ideas
and pull requests are all welcome.

## Getting started

```bash
git clone https://github.com/malharr5/Glowing-Direction-Widget.git
cd Glowing-Direction-Widget
npm ci
npm run dev
```

You need Node.js 20 or newer. `.nvmrc` pins the version CI uses (22).

## Before you open a pull request

```bash
npm run lint    # oxlint
npm run build   # type-check (tsc -b) + production build
```

Both must pass. CI runs the build on every push to `main`.

Please also:

- Keep changes focused. One feature or fix per pull request is easiest to review.
- Check the result visually. Run `npm run dev` and watch the widget through a
  full loop (right turn, straight, left turn) and on a narrow, mobile-sized
  window.
- Respect the motion and performance rules described below.
- Describe what you changed and why. For visual changes, attach a screenshot
  or a short screen recording.

## Where things live

- `src/config/navigation.ts`: instructions, widget size, street grid, driving
  speeds, motion and geometry. Most tuning happens here.
- `src/engine/`: the animation engine (`NavEngine`), the route and city blocks
  (`route.ts`), and the camera and shapes (`geometry.ts`).
- `src/components/`: React components. They declare layers, and the engine
  writes the animated attributes.

## Design and performance rules

- **No React state per frame.** Continuous values are written by the engine
  directly to the DOM or SVG. React should re-render only when the instruction
  text changes.
- **Blur only with SVG filters on layers that rarely change.** CSS
  `filter: blur()` on a layer that moves every frame halves the frame rate on
  many devices.
- **Respect `prefers-reduced-motion`.** New ambient motion must turn off when
  it's set.
- **Keep the visual identity.** That means a black background, a warm orange
  route, a white luminous marker, neutral grey environment lighting and system
  typography. Proposals to change it are welcome in an issue first.

## Reporting bugs

Open an issue with your browser and OS, what you expected, what happened, and
a screenshot or recording if possible.

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
