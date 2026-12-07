/**
 * Central configuration for the navigation widget.
 *
 * Every visual measurement is expressed in "reference units": pixels of the
 * 452 × 452 reference card. At runtime they are multiplied by `u`
 * (actual card height / 452), so the widget scales without distortion.
 *
 * Every timing is in seconds.
 */

export type Turn = -1 | 0 | 1

export interface NavState {
  id: string
  distance: string
  unit: string
  /** Second line under the distance. */
  street: string
  /** -1 left, 0 straight, 1 right. Drives the arrow and the settled road bend. */
  turn: Turn
  /**
   * Optional road "approach": the state is entered with the road at `from`
   * and bends towards `turn` while the state is held. The right-turn state
   * uses this so the loop starts on the reference composition (straight
   * road) and the curve builds as the turn approaches.
   */
  approach?: { from: number; at: number; duration: number }
  /** Card aspect ratio (width / height) while this state is shown. */
  aspect: number
}

export const NAV_STATES: NavState[] = [
  { id: 'right', distance: '500', unit: 'm', street: 'Vinewood St', turn: 1, aspect: 1, approach: { from: 0, at: 1.1, duration: 2.5 } },
  { id: 'straight', distance: '200', unit: 'm', street: 'Continue straight', turn: 0, aspect: 4 / 3 },
  { id: 'left', distance: '400', unit: 'm', street: 'Sunset Blvd', turn: -1, aspect: 4 / 3 },
]

export interface Cue {
  /** Seconds after the transition starts. */
  at: number
}
export interface TweenCue extends Cue {
  duration: number
}

/** Choreography of the transition INTO a state. Staggered, never all at once. */
export interface TransitionSpec {
  distance: Cue
  street: Cue
  arrow: Cue
  road: TweenCue
  aspect: TweenCue
}

export const DEMO = {
  /** How long each state stays settled before the next transition starts. */
  holds: [4.2, 3.0, 3.2],

  /** transitions[i] choreographs the move into NAV_STATES[i]. */
  transitions: [
    // → right turn (loop back): card returns to square first, then the
    // instruction updates, then the road bends.
    {
      aspect: { at: 0, duration: 1.15 },
      distance: { at: 0.35 },
      street: { at: 0.35 },
      arrow: { at: 0.55 },
      road: { at: 0.5, duration: 1.6 },
    },
    // → continue straight: number first, then arrow + road, then 1:1 → 4:3.
    {
      distance: { at: 0 },
      street: { at: 0.1 },
      arrow: { at: 0.4 },
      road: { at: 0.35, duration: 1.5 },
      aspect: { at: 1.55, duration: 1.15 },
    },
    // → left turn: route bends first, then the number, then the arrow.
    {
      road: { at: 0, duration: 1.6 },
      distance: { at: 0.6 },
      street: { at: 0.7 },
      arrow: { at: 0.95 },
      aspect: { at: 0, duration: 0 },
    },
  ] satisfies TransitionSpec[],

  /** Duration of the blur text swap (outgoing + incoming overlap). */
  textDuration: 0.9,
}

/** Apple-like motion curves (cubic-bezier control points). */
export const EASING = {
  /** Road curvature: slow in, long gentle settle. */
  road: [0.45, 0, 0.15, 1] as const,
  /** Container resize: quick response, soft landing (iOS sheet-like). */
  aspect: [0.32, 0.72, 0, 1] as const,
  /** Seek / manual blend. */
  blend: [0.25, 0.1, 0.25, 1] as const,
}

/** Damped spring for the direction arrow morph. */
export const ARROW_SPRING = { stiffness: 150, dampingRatio: 0.84 }

/**
 * Continuous "living" motion. Everything here runs on the demo clock, so it
 * freezes on pause and is switched off under prefers-reduced-motion.
 */
export const MOTION = {
  /** Forward travel speed, in ground depth units per second. */
  speed: 0.5,
  /** Light glints that ride along the lane lines towards the viewer. */
  glints: { lanes: [-0.6, -0.26, 0.26, 0.6], period: 0.78, length: 0.2, zMin: 0.85, zMax: 2.3 },
  /** Light pulses travelling down the orange route into the marker. */
  pulses: { width: 0.1, period: 1.15, length: 0.24, zMin: 1.12, zMax: 2.7 },
  /** Camera: tiny lateral sway (ground units) + drift towards the turn side. */
  camera: { sway: 0.012, swayPeriod: 9.5, turnDrift: 0.018 },
  /** Marker float (px in reference units) and forward/back surge (fraction of depth). */
  marker: {
    lift: 2.6,
    liftPeriod: 3.1,
    surge: 0.014,
    surgePeriod: 5.3,
    /** Look-ahead depth used to orient the marker towards the curve. */
    lookAheadD: 245,
    headingFactor: 0.45,
    maxHeading: 10,
    /** Fraction of the heading applied as 3D yaw (rotateY). */
    yaw: 0.9,
    spring: { stiffness: 26, dampingRatio: 1 },
  },
  /** Diffuse reflective rays on the ground (lateral offset, width). */
  rays: [
    [-1.3, 0.5],
    [-0.8, 0.26],
    [-0.43, 0.2],
    [0.43, 0.2],
    [0.8, 0.26],
    [1.3, 0.5],
  ] as const,
  /** Narrow silver highlights hugging selected lane edges. */
  highlights: [-0.63, -0.288, 0.288, 0.63],
  highlightWidth: 0.009,
}

/** Manual aspect switch and seek blend durations. */
export const UI_TIMING = { manualAspect: 1.0, seekBlend: 0.7 }

/** Geometry measured from the reference image (reference units). */
export const GEOMETRY = {
  base: 452,
  radius: 55,
  /** Vanishing point: x offset from card centre, y relative to card top. */
  vanishX: -8,
  horizonY: -39,
  /**
   * Perspective scale. A ground point at lateral X, depth Z projects to
   * screen x = vx + X·F/Z, y = horizonY + F/Z (card bottom ⇔ Z = 1).
   */
  focal: 491,
  /** Lane line lateral positions (ground units) and width. */
  lanes: [-0.94, -0.6, -0.26, 0.26, 0.6, 0.94],
  laneWidth: 0.044,
  /** Route ribbon. */
  routeX: 0.02,
  routeWidth: 0.145,
  glowWidth: 0.25,
  spillWidth: 0.62,
  tailWidth: 0.135,
  /** Screen depth range (d = y − horizonY) drawn for road elements. */
  dFar: 150,
  dNear: 540,
  /** Route core ends under the marker, tail starts there. */
  dRouteEnd: 430,
  dTailStart: 425,
  /** Depth where the road starts bending (just ahead of the marker tip). */
  curveStartD: 352,
  /** Lateral bend at full turn, per (Z − Zstart)². */
  curveStrength: 0.6,
  /** Marker sprite (rounded triangle). Tip / base y relative to card top. */
  marker: { width: 105, height: 78, tipY: 320, baseY: 398 },
  /** Header. */
  arrowBox: { x: 35, y: 44, w: 105, h: 100 },
  distance: { fontSize: 47, baseline: 85 },
  street: { fontSize: 34, baseline: 127 },
  /** Square: text centred at width/2 + 4. Landscape: left-aligned here. */
  textCenterOffset: 4,
  textLeftLandscape: 166,
  textMinLeft: 150,
  textRightMargin: 28,
}
