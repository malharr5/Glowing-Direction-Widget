/** Cubic-bezier easing (same maths as CSS `cubic-bezier()`). */
export type Bezier = readonly [number, number, number, number]

export function cubicBezier([x1, y1, x2, y2]: Bezier): (t: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t
  const sy = (t: number) => ((ay * t + by) * t + cy) * t
  const dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  const solve = (x: number) => {
    let t = x
    for (let i = 0; i < 8; i++) {
      const err = sx(t) - x
      if (Math.abs(err) < 1e-6) return t
      const d = dx(t)
      if (Math.abs(d) < 1e-6) break
      t -= err / d
    }
    let lo = 0
    let hi = 1
    t = x
    while (lo < hi) {
      const v = sx(t)
      if (Math.abs(v - x) < 1e-6) return t
      if (x > v) lo = t
      else hi = t
      t = (lo + hi) / 2
      if (hi - lo < 1e-7) break
    }
    return t
  }
  return (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : sy(solve(x)))
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Semi-implicit Euler damped spring, sub-stepped for stability. */
export class Spring {
  x: number
  v = 0
  target: number
  private k: number
  private c: number
  constructor(value: number, stiffness: number, dampingRatio: number) {
    this.x = value
    this.target = value
    this.k = stiffness
    this.c = 2 * dampingRatio * Math.sqrt(stiffness)
  }
  set(value: number) {
    this.x = value
    this.target = value
    this.v = 0
  }
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240)))
    const h = dt / n
    for (let i = 0; i < n; i++) {
      const a = -this.k * (this.x - this.target) - this.c * this.v
      this.v += a * h
      this.x += this.v * h
    }
    if (Math.abs(this.x - this.target) < 1e-5 && Math.abs(this.v) < 1e-4) {
      this.x = this.target
      this.v = 0
    }
  }
  get settled() {
    return this.x === this.target && this.v === 0
  }
}
