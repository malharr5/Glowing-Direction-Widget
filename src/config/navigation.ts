/**
 * Central configuration for the navigation widget.
 *
 * Visual measurements are "reference units": pixels of the 452-wide reference
 * card. At runtime they are multiplied by `u` (widget width / 452), so the
 * widget scales without distortion. World measurements (streets, route) are
 * ground units: 1 = the camera's distance to the bottom edge of the widget.
 * Times are seconds.
 */

export type Turn = -1 | 0 | 1

export interface NavState {
  id: string
  /** Label in the instruction header. */
  direction: string
  distance: string
  unit: string
  street: string
  /** -1 left, 0 straight, 1 right: drives the header arrow. */
  turn: Turn
}

export const NAV_STATES: NavState[] = [
  { id: 'right', direction: 'Right', distance: '500', unit: 'm', street: 'Vinewood St', turn: 1 },
  { id: 'straight', direction: 'Straight', distance: '200', unit: 'm', street: 'Continue straight', turn: 0 },
  { id: 'left', direction: 'Left', distance: '400', unit: 'm', street: 'Sunset Blvd', turn: -1 },
]

/**
 * iOS Home Screen large widget, iPhone 6.7" / 6.9" class: 364 × 382 pt
 * (Apple Human Interface Guidelines, Widgets → Specifications).
 */
export const WIDGET = {
  widthPt: 364,
  heightPt: 382,
  /** Reference-unit width; height follows the iOS ratio exactly. */
  base: 452,
  get height() {
    return (this.base * this.heightPt) / this.widthPt
  },
  /** ≈ 22 pt widget corner radius on a 364 pt widget, in reference units. */
  radius: (22 / 364) * 452,
  /** Largest on-screen width in CSS px. */
  maxWidth: 452,
}

/**
 * The street network and the route the vehicle drives through it.
 *
 * Streets form a grid with one cell of size cellX × cellY that repeats. The
 * route is a staircase: north along x = 0, right turn onto the east–west street
 * at y = cellY, east, left turn onto the north–south street at x = cellX, and
 * so on. After one right + left turn the heading is back to north, one cell
 * along: the loop is seamless.
 */
export const CITY = {
  cellX: 4.6,
  cellY: 4.6,
  /** Extra north–south street inside each cell (crossed during "straight"). */
  midX: 2.1,
  /** Extra east–west street: only east of x = 0, a T-junction on the right. */
  midY: 2.9,
  /** Diagonal street merging into the north–south street from the left. */
  diagonal: { fromY: 2.9, toFraction: 0.58 },
  /** Kerb half-width of every street (the reference's inner lines). */
  halfWidth: 0.26,
  /** Sidewalk depth: building line sits at 0.26 + 0.34 = 0.6 (the outer lines). */
  sidewalk: 0.34,
  kerbRadius: 0.24,
  lineWidth: 0.044,
  /** Route turn radius through junctions (centre line to centre line). */
  turnRadius: 0.45,
}

export const DRIVE = {
  /** Cruising speed on straights and the slower speed through turns. */
  speed: 0.7,
  turnSpeed: 0.42,
  /** Distance over which the vehicle slows into / speeds out of a turn. */
  easeDistance: 1.0,
  /** The camera sits this far behind the vehicle… */
  cameraLag: 1.12,
  /** …looking along the chord between these route points behind/ahead of it. */
  cameraChord: { behind: 0.9, ahead: 0.55 },
  /** Route position the demo starts (and restarts) at: the reference view. */
  start: 1.15,
  /** "Straight" is shown for this long after the right turn, then "Left". */
  straightShown: 1.9,
  /** Stagger of the header update after an instruction change. */
  stagger: { distance: 0, direction: 0.08, street: 0.12, arrow: 0.3 },
  /** Light pulses travelling down the route towards the vehicle. */
  pulses: { period: 1.15, length: 0.24, width: 0.1, speed: 0.55, ahead: 3.4 },
}

/** Damped spring for the header arrow morph. */
export const ARROW_SPRING = { stiffness: 150, dampingRatio: 0.84 }

/** Ambient motion (off under prefers-reduced-motion). */
export const MOTION = {
  camera: { sway: 0.01, swayPeriod: 9.5 },
  marker: {
    lift: 2.2,
    liftPeriod: 3.1,
    surge: 0.012,
    surgePeriod: 5.3,
    /** Heading is the vehicle's heading relative to the camera, plus a look-ahead. */
    lookAhead: 0.3,
    headingFactor: 0.7,
    maxHeading: 26,
    yaw: 0.45,
    /** Marker laid back slightly onto the road (degrees), for a 3D feel. */
    tilt: 12,
    spring: { stiffness: 40, dampingRatio: 0.95 },
  },
  /** Reflective rays rotate a little with the camera's turn rate. */
  rayTurnFactor: 9,
}

/** Geometry measured from the reference image (reference units). */
export const GEOMETRY = {
  /** Vanishing point: x offset from widget centre, y relative to widget top. */
  vanishX: -8,
  horizonY: -29,
  /** Perspective scale: screen depth d = F / Z. */
  focal: 491,
  zNear: 0.55,
  zFar: 7,
  /** Route ribbons (ground units). */
  routeWidth: 0.145,
  glowWidth: 0.25,
  spillWidth: 0.62,
  tailWidth: 0.135,
  /** Screen depth range used by depth-keyed gradients. */
  dFar: 150,
  dNear: 560,
  /** Marker sprite. Rear edge y relative to widget top (vehicle position). */
  marker: { width: 105, height: 86, tipY: 322, baseY: 408 },
  /** Instruction header panel. */
  header: {
    inset: 14,
    height: 112,
    padding: 18,
    /** Arrow glyph scale inside the panel. */
    arrowScale: 0.72,
    textLeft: 128,
    distance: { fontSize: 44, baseline: 65 },
    street: { fontSize: 27, baseline: 101 },
    pill: { fontSize: 14, height: 26, padX: 10 },
  },
}
