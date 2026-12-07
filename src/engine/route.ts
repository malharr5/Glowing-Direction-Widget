import { CITY, DRIVE } from '../config/navigation'

export type Vec = [number, number]

/** Heading angle θ: 0 = north (+y), positive = clockwise (towards +x). */
export const dirOf = (theta: number): Vec => [Math.sin(theta), Math.cos(theta)]

interface Piece {
  start: number
  length: number
  at(t: number): { p: Vec; h: number }
  arc: boolean
}

/**
 * The vehicle's route through the street grid, as a function of distance s.
 * One period = north straight → right turn → east straight → left turn. It is
 * periodic: pose(s + period) = pose(s) shifted by one grid cell.
 */
export class Route {
  readonly period: number
  readonly pieces: Piece[]
  /** Route positions (within a period) where the instruction changes. */
  readonly straightAt: number
  readonly leftAt: number
  readonly rightArcEnd: number

  constructor() {
    const R = CITY.turnRadius
    const X = CITY.cellX
    const Y = CITY.cellY
    const quarter = (Math.PI / 2) * R
    const pieces: Piece[] = []
    let s = 0
    const push = (length: number, arc: boolean, at: Piece['at']) => {
      pieces.push({ start: s, length, at, arc })
      s += length
    }
    // North along x = 0.
    push(Y - 2 * R, false, (t) => ({ p: [0, R + t * (Y - 2 * R)], h: 0 }))
    // Right turn onto y = Y.
    push(quarter, true, (t) => {
      const f = (t * Math.PI) / 2
      return { p: [R - R * Math.cos(f), Y - R + R * Math.sin(f)], h: f }
    })
    // East along y = Y.
    push(X - 2 * R, false, (t) => ({ p: [R + t * (X - 2 * R), Y], h: Math.PI / 2 }))
    // Left turn onto x = X.
    push(quarter, true, (t) => {
      const f = (t * Math.PI) / 2
      return { p: [X - R + R * Math.sin(f), Y + R - R * Math.cos(f)], h: Math.PI / 2 - f }
    })
    this.pieces = pieces
    this.period = s
    this.rightArcEnd = pieces[1].start + pieces[1].length
    this.straightAt = this.rightArcEnd
    this.leftAt = this.rightArcEnd + DRIVE.straightShown
  }

  pose(s: number): { p: Vec; h: number } {
    const k = Math.floor(s / this.period)
    const local = s - k * this.period
    let piece = this.pieces[this.pieces.length - 1]
    for (const pc of this.pieces) {
      if (local < pc.start + pc.length) {
        piece = pc
        break
      }
    }
    const { p, h } = piece.at(Math.min(1, Math.max(0, (local - piece.start) / piece.length)))
    return { p: [p[0] + k * CITY.cellX, p[1] + k * CITY.cellY], h }
  }

  /** Instruction index (0 right, 1 straight, 2 left) at route position s. */
  stateAt(s: number) {
    const local = ((s % this.period) + this.period) % this.period
    if (local < this.straightAt) return 0
    if (local < this.leftAt) return 1
    return 2
  }

  /** Start of a state within the period that contains s (for stepping). */
  stateStart(index: number) {
    return index === 0 ? DRIVE.start : index === 1 ? this.straightAt : this.leftAt
  }

  /** Distance from s to the nearest turn (0 inside one). */
  distanceToTurn(s: number) {
    const local = ((s % this.period) + this.period) % this.period
    let best = Infinity
    for (const pc of this.pieces) {
      if (!pc.arc) continue
      for (const shift of [-this.period, 0, this.period]) {
        const a = pc.start + shift
        const b = a + pc.length
        const d = local < a ? a - local : local > b ? local - b : 0
        best = Math.min(best, d)
      }
    }
    return best
  }

  /** World points along the route from s0 to s1, sampled every `step`. */
  sample(s0: number, s1: number, step: number): Vec[] {
    const n = Math.max(1, Math.ceil((s1 - s0) / step))
    const pts: Vec[] = []
    for (let i = 0; i <= n; i++) pts.push(this.pose(s0 + ((s1 - s0) * i) / n).p)
    return pts
  }
}

// ── City blocks ──────────────────────────────────────────────────────────────

/** Clip a convex/concave polygon to the half-plane n·p ≥ c (Sutherland–Hodgman). */
export function clipHalfPlane(poly: Vec[], n: Vec, c: number): Vec[] {
  const out: Vec[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const da = a[0] * n[0] + a[1] * n[1] - c
    const db = b[0] * n[0] + b[1] * n[1] - c
    if (da >= 0) out.push(a)
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db)
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
  }
  return out
}

/** Inset a convex polygon (counter-clockwise) by distance d. */
function inset(poly: Vec[], d: number): Vec[] | null {
  const n = poly.length
  const lines: { p: Vec; dir: Vec }[] = []
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const dir: Vec = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    const nrm: Vec = [-dir[1], dir[0]] // inward for CCW
    lines.push({ p: [a[0] + nrm[0] * d, a[1] + nrm[1] * d], dir })
  }
  const out: Vec[] = []
  for (let i = 0; i < n; i++) {
    const l1 = lines[(i - 1 + n) % n]
    const l2 = lines[i]
    const cross = l1.dir[0] * l2.dir[1] - l1.dir[1] * l2.dir[0]
    if (Math.abs(cross) < 1e-6) return null
    const t = ((l2.p[0] - l1.p[0]) * l2.dir[1] - (l2.p[1] - l1.p[1]) * l2.dir[0]) / cross
    out.push([l1.p[0] + l1.dir[0] * t, l1.p[1] + l1.dir[1] * t])
  }
  // Reject if the inset flipped (block too small).
  let area = 0
  for (let i = 0; i < n; i++) {
    const a = out[i]
    const b = out[(i + 1) % n]
    area += a[0] * b[1] - b[0] * a[1]
  }
  return area > 0.02 ? out : null
}

/** Closed outline of a polygon with smoothly rounded corners, as world points. */
function roundedOutline(poly: Vec[], radius: number, steps = 4): Vec[] {
  const n = poly.length
  const pts: Vec[] = []
  for (let i = 0; i < n; i++) {
    const p = poly[i]
    const a = poly[(i - 1 + n) % n]
    const b = poly[(i + 1) % n]
    const la = Math.hypot(a[0] - p[0], a[1] - p[1])
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1])
    const cut = Math.min(radius, la * 0.45, lb * 0.45)
    const p0: Vec = [p[0] + ((a[0] - p[0]) / la) * cut, p[1] + ((a[1] - p[1]) / la) * cut]
    const p2: Vec = [p[0] + ((b[0] - p[0]) / lb) * cut, p[1] + ((b[1] - p[1]) / lb) * cut]
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const u = 1 - t
      pts.push([u * u * p0[0] + 2 * u * t * p[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p[1] + t * t * p2[1]])
    }
  }
  return pts
}

export interface Block {
  kerb: Vec[]
  building: Vec[] | null
  bounds: [number, number, number, number]
}

/** Blocks of one grid cell (cell-local coordinates). */
export function buildCellBlocks(): Block[] {
  const { cellX: X, cellY: Y, midX, midY, halfWidth: w, sidewalk, kerbRadius } = CITY
  const rect = (x0: number, y0: number, x1: number, y1: number): Vec[] => [
    [x0 + w, y0 + w],
    [x1 - w, y0 + w],
    [x1 - w, y1 - w],
    [x0 + w, y1 - w],
  ]
  const polys: Vec[][] = [rect(0, 0, midX, midY), rect(0, midY, midX, Y)]
  // East column has no mid street (T-junction); a diagonal street runs from the
  // mid street at x = midX north-east, merging into the street at x = X.
  const tall = rect(midX, 0, X, Y)
  const a: Vec = [midX, CITY.diagonal.fromY]
  const b: Vec = [X, CITY.diagonal.fromY + (Y - CITY.diagonal.fromY) * CITY.diagonal.toFraction]
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  const nrm: Vec = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
  const c = nrm[0] * a[0] + nrm[1] * a[1]
  polys.push(clipHalfPlane(tall, nrm, c + w))
  polys.push(clipHalfPlane(tall, [-nrm[0], -nrm[1]], -c + w))

  return polys
    .filter((p) => p.length >= 3)
    .map((p) => {
      const kerb = roundedOutline(p, kerbRadius)
      const inner = inset(p, sidewalk)
      const building = inner ? roundedOutline(inner, Math.max(0.06, kerbRadius - sidewalk * 0.5)) : null
      const xs = p.map((q) => q[0])
      const ys = p.map((q) => q[1])
      return { kerb, building, bounds: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
    })
}
