import { GEOMETRY as G } from '../config/navigation'
import type { Vec } from './route'

type Pt = readonly [number, number]

const f1 = (n: number) => Math.round(n * 10) / 10


/**
 * Chase camera over the ground plane. World points are moved into camera
 * space (X right, Z forward), clipped at the near plane, then projected:
 *   x = vanishX + (X − sway) · F / Z,   y = horizonY + F / Z
 * Everything — kerbs, route, glow — goes through the same projection, so the
 * whole environment turns together when the vehicle turns.
 */
export class Camera {
  private px = 0
  private py = 0
  private fx = 0
  private fy = 1
  private sway = 0
  private vx = 0
  private u = 1

  set(pos: Vec, heading: number, sway: number, width: number, u: number) {
    this.px = pos[0]
    this.py = pos[1]
    this.fx = Math.sin(heading)
    this.fy = Math.cos(heading)
    this.sway = sway
    this.u = u
    this.vx = width / 2 + G.vanishX * u
  }

  get vanishX() {
    return this.vx
  }

  /** World → camera space [X, Z]. */
  toCam(p: Vec): Vec {
    const dx = p[0] - this.px
    const dy = p[1] - this.py
    // right = (fy, −fx)
    return [dx * this.fy - dy * this.fx, dx * this.fx + dy * this.fy]
  }

  project(c: Vec): Vec {
    const d = G.focal / c[1]
    return [this.vx + (c[0] - this.sway) * d * this.u, (G.horizonY + d) * this.u]
  }

  /** Clip a camera-space polygon to the near plane and project it. */
  private polygon(cam: Vec[]): string {
    const clipped = clipNear(cam)
    if (clipped.length < 3) return ''
    let out = ''
    for (let i = 0; i < clipped.length; i++) {
      const q = this.project(clipped[i])
      out += `${i ? 'L' : 'M'}${f1(q[0])} ${f1(q[1])}`
    }
    return out + 'Z'
  }

  /** Is a world-space box (minx, miny, maxx, maxy) possibly in view? */
  visible(b: readonly [number, number, number, number]): boolean {
    const cs = [this.toCam([b[0], b[1]]), this.toCam([b[2], b[1]]), this.toCam([b[2], b[3]]), this.toCam([b[0], b[3]])]
    if (cs.every((c) => c[1] < G.zNear) || cs.every((c) => c[1] > G.zFar)) return false
    if (cs.every((c) => c[0] > 0.6 * Math.max(c[1], 0) + 0.4)) return false
    if (cs.every((c) => c[0] < -0.6 * Math.max(c[1], 0) - 0.4)) return false
    return true
  }

  /** Filled polygon from world points. */
  fill(world: Vec[]): string {
    return this.polygon(world.map((p) => this.toCam(p)))
  }

  /**
   * A painted line of ground width w along a world polyline, as one quad per
   * segment (consistently wound, so overlaps never cancel). Width tapers with
   * distance exactly like a real road marking.
   */
  line(world: Vec[], w: number, closed = false): string {
    const cam = world.map((p) => this.toCam(p))
    const n = cam.length
    let out = ''
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = cam[i]
      const b = cam[(i + 1) % n]
      if (a[1] < G.zNear && b[1] < G.zNear) continue
      if (a[1] > G.zFar && b[1] > G.zFar) continue
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 1e-5) continue
      const nx = (-(b[1] - a[1]) / len) * (w / 2)
      const nz = ((b[0] - a[0]) / len) * (w / 2)
      // Extend each quad a hair along the segment so joints have no seams.
      const ex = ((b[0] - a[0]) / len) * (w / 4)
      const ez = ((b[1] - a[1]) / len) * (w / 4)
      out += this.polygon([
        [a[0] + nx - ex, a[1] + nz - ez],
        [b[0] + nx + ex, b[1] + nz + ez],
        [b[0] - nx + ex, b[1] - nz + ez],
        [a[0] - nx - ex, a[1] - nz - ez],
      ])
    }
    return out
  }

  /** Continuous ribbon of width w centred on a world polyline (the route). */
  ribbon(world: Vec[], w: number): string {
    const n = world.length
    if (n < 2) return ''
    const left: Vec[] = []
    const right: Vec[] = []
    for (let i = 0; i < n; i++) {
      const a = world[Math.max(0, i - 1)]
      const b = world[Math.min(n - 1, i + 1)]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      // Ground normal to the right of travel.
      const rx = ((b[1] - a[1]) / len) * (w / 2)
      const ry = (-(b[0] - a[0]) / len) * (w / 2)
      left.push(this.toCam([world[i][0] - rx, world[i][1] - ry]))
      right.push(this.toCam([world[i][0] + rx, world[i][1] + ry]))
    }
    return this.polygon([...left, ...right.reverse()])
  }

  /** Ellipse on the ground in camera space (centre X, Z; radii rx, rz). */
  groundEllipse(X: number, Z: number, rx: number, rz: number, n = 28): string {
    const pts: Vec[] = []
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2
      pts.push([X + Math.cos(t) * rx, Z + Math.sin(t) * rz])
    }
    return this.polygon(pts)
  }
}

/** Sutherland–Hodgman clip against Z ≥ zNear (works for concave polygons too). */
function clipNear(poly: Vec[]): Vec[] {
  const out: Vec[] = []
  const z = G.zNear
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const ina = a[1] >= z
    const inb = b[1] >= z
    if (ina) out.push(a)
    if (ina !== inb) {
      const t = (z - a[1]) / (b[1] - a[1])
      out.push([a[0] + (b[0] - a[0]) * t, z])
    }
  }
  return out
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

/**
 * Marker: a navigation arrowhead — a prominent rounded tip, a broad body with
 * gently convex sides, and an arched back edge (from the shape reference).
 * 105 × 86 box, reference units; the rear corners sit on the bottom edge.
 */
export const MARKER_PATH = (() => {
  const r = (n: number) => Math.round(n * 10) / 10
  const P = (x: number, y: number) => `${r(x)} ${r(y)}`
  return [
    `M${P(42, 9)}`,
    `C${P(47.5, -1.5)} ${P(57.5, -1.5)} ${P(63, 9)}`, // broad, rounded tip
    `C${P(78, 34)} ${P(93, 56)} ${P(102, 70)}`, // right side
    `C${P(109, 80)} ${P(105, 88)} ${P(95, 86.5)}`, // right rear corner
    `C${P(80, 84)} ${P(66, 74)} ${P(52.5, 74)}`, // back edge, gently arched
    `C${P(39, 74)} ${P(25, 84)} ${P(10, 86.5)}`,
    `C${P(0, 88)} ${P(-4, 80)} ${P(3, 70)}`, // left rear corner
    `C${P(12, 56)} ${P(27, 34)} ${P(42, 9)}Z`, // left side
  ].join('')
})()

/** Covers the marker box; used with a clip for the soft side shading. */
export const MARKER_FACET = `M-10 -10 L115 -10 L115 100 L-10 100 Z`
