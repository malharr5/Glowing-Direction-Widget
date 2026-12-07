import { GEOMETRY as G } from '../config/navigation'

type Pt = readonly [number, number]
const f1 = (n: number) => Math.round(n * 10) / 10

/** Viewport the road is projected into (all values in CSS px). */
export interface RoadFrame {
  width: number
  height: number
  u: number
  /** -1 … 1, signed amount of bend (right positive). */
  turn: number
  /** Lateral camera position in ground units (subtle sway → real parallax). */
  camX?: number
}

/**
 * Ground-plane perspective camera.
 * A point at lateral X and depth Z maps to:
 *   x = vanishX + X · F / Z,   y = horizonY + F / Z
 * The road centre line bends with X(Z) = c · max(0, Z − Zs)².
 * Offsets are applied along the true ground normal of that curve, so lanes stay
 * parallel and widths taper with distance exactly like painted road markings.
 */
export class RoadCamera {
  private vx = 0
  private u = 1
  private c = 0
  private camX = 0
  private zs = G.focal / G.curveStartD

  update(frame: RoadFrame) {
    this.u = frame.u
    this.vx = frame.width / 2 + G.vanishX * frame.u
    this.c = frame.turn * G.curveStrength
    this.camX = frame.camX ?? 0
  }

  /** Vanishing-point x in px (for haze placement). */
  get vanishX() {
    return this.vx
  }

  private project(X: number, Z: number): Pt {
    const d = G.focal / Z
    // Lateral camera offset moves near ground more than far ground: parallax.
    return [this.vx + (X - this.camX) * d * this.u, (G.horizonY + d) * this.u]
  }

  /** Point on the parallel curve at lateral offset `a`, at centre-line depth Z. */
  private offsetPoint(Z: number, a: number): Pt {
    const k = Math.max(0, Z - this.zs)
    const Xc = this.c * k * k
    const t = 2 * this.c * k // dX/dZ
    const inv = 1 / Math.sqrt(1 + t * t)
    return this.project(Xc + a * inv, Z - a * t * inv)
  }

  /** Closed ribbon between lateral offsets a−w/2 … a+w/2, from depth dFar to dNear. */
  ribbon(a: number, w: number, dFar: number, dNear: number, samples = 36): string {
    const left: string[] = []
    const right: string[] = []
    for (let i = 0; i <= samples; i++) {
      // Sample evenly in screen depth so detail lands where it is visible.
      const d = dFar + ((dNear - dFar) * i) / samples
      const Z = G.focal / d
      const l = this.offsetPoint(Z, a - w / 2)
      const r = this.offsetPoint(Z, a + w / 2)
      left.push(`${f1(l[0])} ${f1(l[1])}`)
      right.push(`${f1(r[0])} ${f1(r[1])}`)
    }
    return `M${left.join('L')}L${right.reverse().join('L')}Z`
  }

  /** Open polyline along lateral offset `a` (used for the tail's orange edges). */
  line(a: number, dFar: number, dNear: number, samples = 8): string {
    const pts: string[] = []
    for (let i = 0; i <= samples; i++) {
      const d = dFar + ((dNear - dFar) * i) / samples
      const p = this.offsetPoint(G.focal / d, a)
      pts.push(`${f1(p[0])} ${f1(p[1])}`)
    }
    return `M${pts.join('L')}`
  }

  /**
   * Repeating world-space segments along lateral offset `a` (lane glints,
   * route pulses). `travel` scrolls them towards the camera, so they grow
   * and speed up as they approach, exactly like real road markings.
   */
  segments(a: number, w: number, period: number, length: number, travel: number, zMin: number, zMax: number, samples = 4): string {
    let out = ''
    const phase = (((-travel % period) + period) % period)
    for (let z = zMin - period + phase; z < zMax; z += period) {
      const z1 = Math.max(z, zMin)
      const z2 = Math.min(z + length, zMax)
      if (z2 - z1 < 0.01) continue
      out += this.ribbon(a, w, G.focal / z2, G.focal / z1, samples)
    }
    return out
  }

  /** A circle on the ground plane (radii rx, rz in ground units), seen in perspective. */
  groundEllipse(Z0: number, a: number, rx: number, rz: number, n = 28): string {
    const pts: string[] = []
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2
      const p = this.offsetPoint(Z0 + Math.sin(t) * rz, a + Math.cos(t) * rx)
      pts.push(`${f1(p[0])} ${f1(p[1])}`)
    }
    return `M${pts.join('L')}Z`
  }

  /** Screen position of the route centre at screen depth d. */
  routePoint(d: number): Pt {
    return this.offsetPoint(G.focal / d, G.routeX)
  }
}

/** Screen y (px) of a given screen depth, for gradients. */
export const depthToY = (d: number, u: number) => (G.horizonY + d) * u

/**
 * Rounded polygon with smooth (cubic) corners — closer to Apple's continuous
 * corners than circular arcs. `cut` is how far each corner eats into its edges.
 */
export function roundedPolygon(points: Pt[], cuts: number[], smooth = 0.58): string {
  const n = points.length
  let d = ''
  for (let i = 0; i < n; i++) {
    const p = points[i]
    const prev = points[(i - 1 + n) % n]
    const next = points[(i + 1) % n]
    const c = cuts[i]
    const toPrev = norm(prev[0] - p[0], prev[1] - p[1])
    const toNext = norm(next[0] - p[0], next[1] - p[1])
    const a: Pt = [p[0] + toPrev[0] * c, p[1] + toPrev[1] * c]
    const b: Pt = [p[0] + toNext[0] * c, p[1] + toNext[1] * c]
    const c1: Pt = [a[0] + (p[0] - a[0]) * smooth, a[1] + (p[1] - a[1]) * smooth]
    const c2: Pt = [b[0] + (p[0] - b[0]) * smooth, b[1] + (p[1] - b[1]) * smooth]
    d += `${i === 0 ? 'M' : 'L'}${f1(a[0])} ${f1(a[1])}C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(b[0])} ${f1(b[1])}`
  }
  return d + 'Z'
}
function norm(x: number, y: number): Pt {
  const l = Math.hypot(x, y) || 1
  return [x / l, y / l]
}

/**
 * Direction arrow as one continuous shape, parameterised by the turn angle θ
 * (radians, right positive). θ = ±π/2 is a turn, 0 is straight. Animating θ
 * bends the same glyph instead of swapping icons.
 * Coordinates are reference units in a 180 × 170 viewBox anchored at the card's
 * top-left, so the right-turn glyph matches the reference position exactly.
 */
export const ARROW = {
  stroke: 20,
  radius: 20,
  arm: 17,
  headLength: 39,
  headHalf: 23,
  bottom: 156,
  /** Horizontal centre of the glyph box; the stem sits 32.5 left of it for a right turn. */
  boxCenter: 76.5,
  stemOffset: 32.5,
  /** Arc start height for a full turn, and extra stem length when straight. */
  bendY: 87.5,
  straightExtra: 12.5,
}

export function arrowGeometry(theta: number) {
  const s = Math.sign(theta) || 1
  const a = Math.abs(theta)
  const sin = Math.sin(a)
  const x0 = ARROW.boxCenter - s * ARROW.stemOffset * sin
  const yc = ARROW.bendY + ARROW.straightExtra * Math.cos(a)
  const r = ARROW.radius
  let stem = `M${f1(x0)} ${ARROW.bottom}L${f1(x0)} ${f1(yc)}`
  let ex = x0
  let ey = yc
  if (a > 1e-3) {
    const cx = x0 + s * r
    ex = cx - s * r * Math.cos(a)
    ey = yc - r * sin
    stem += `A${r} ${r} 0 0 ${s > 0 ? 1 : 0} ${f1(ex)} ${f1(ey)}`
  }
  const hx = s * sin
  const hy = -Math.cos(a)
  const bx = ex + hx * ARROW.arm
  const by = ey + hy * ARROW.arm
  stem += `L${f1(bx + hx * 2)} ${f1(by + hy * 2)}` // tuck under the head, no seam
  const nx = -hy
  const ny = hx
  const tip: Pt = [bx + hx * ARROW.headLength, by + hy * ARROW.headLength]
  const c1: Pt = [bx + nx * ARROW.headHalf, by + ny * ARROW.headHalf]
  const c2: Pt = [bx - nx * ARROW.headHalf, by - ny * ARROW.headHalf]
  const head = roundedPolygon([tip, c1, c2], [6.5, 4.5, 4.5], 0.6)
  // Light falls from the arrow head towards the stem: the fade follows the glyph.
  const gradient = {
    x1: f1(tip[0]),
    y1: f1(Math.min(tip[1], by) - 4),
    x2: f1(x0 - s * 8 * sin),
    y2: ARROW.bottom - 14,
  }
  return { stem, head, gradient }
}

/** Marker: rounded triangle in a 105 × 78 box (reference units). */
export const MARKER_PATH = roundedPolygon(
  [
    [52.5, -15],
    [116, 80],
    [-11, 80],
  ],
  [34, 22, 22],
  0.66,
)
