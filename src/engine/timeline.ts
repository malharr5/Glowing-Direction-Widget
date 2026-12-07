import { DEMO, EASING, NAV_STATES, type TransitionSpec } from '../config/navigation'
import { cubicBezier, lerp } from './easing'

interface Segment {
  start: number
  duration: number
  from: number
  to: number
}
interface Step {
  time: number
  index: number
}

const roadEase = cubicBezier(EASING.road)
const aspectEase = cubicBezier(EASING.aspect)

/**
 * Pure, deterministic description of one demo loop. Every continuous value is a
 * function of time, so pausing, seeking and looping can never drift.
 */
export class Timeline {
  readonly cycle: number
  /** Start time of the transition into each state (state 0 → its return). */
  readonly transitionStart: number[] = []
  private road: Segment[] = []
  private roadStart = 0
  private aspect: Segment[] = []
  private distance: Step[] = []
  private street: Step[] = []
  private arrow: Step[] = []

  constructor(speed = 1) {
    const n = NAV_STATES.length
    const specs = DEMO.transitions as TransitionSpec[]
    const first = NAV_STATES[0]
    this.roadStart = first.approach ? first.approach.from : first.turn
    if (first.approach)
      this.road.push({ start: first.approach.at * speed, duration: first.approach.duration * speed, from: first.approach.from, to: first.turn })
    let t = DEMO.holds[0] * speed
    for (let k = 1; k <= n; k++) {
      const i = k % n
      const prev = NAV_STATES[(i - 1 + n) % n]
      const next = NAV_STATES[i]
      const s = specs[i]
      this.transitionStart[i] = t
      const prevSettled = prev.turn
      const enter = next.approach ? next.approach.from : next.turn
      this.road.push({ start: t + s.road.at * speed, duration: s.road.duration * speed, from: prevSettled, to: enter })
      if (prev.aspect !== next.aspect)
        this.aspect.push({ start: t + s.aspect.at * speed, duration: s.aspect.duration * speed, from: prev.aspect, to: next.aspect })
      this.distance.push({ time: t + s.distance.at * speed, index: i })
      this.street.push({ time: t + s.street.at * speed, index: i })
      this.arrow.push({ time: t + s.arrow.at * speed, index: i })
      const length = Math.max(
        s.road.at + s.road.duration,
        s.aspect.at + s.aspect.duration,
        s.distance.at + DEMO.textDuration,
        s.street.at + DEMO.textDuration,
        s.arrow.at + 0.9,
      )
      t += length * speed
      if (k < n) {
        if (next.approach)
          this.road.push({ start: t + next.approach.at * speed, duration: next.approach.duration * speed, from: next.approach.from, to: next.turn })
        t += DEMO.holds[i] * speed
      }
    }
    this.cycle = t
  }

  private track(segs: Segment[], t: number, initial: number, ease: (x: number) => number) {
    let v = initial
    for (const s of segs) {
      if (t < s.start) break
      if (s.duration <= 0 || t >= s.start + s.duration) v = s.to
      else return lerp(s.from, s.to, ease((t - s.start) / s.duration))
    }
    return v
  }
  private step(steps: Step[], t: number) {
    let idx = 0
    for (const s of steps) {
      if (t < s.time) break
      idx = s.index
    }
    return idx
  }

  wrap(t: number) {
    return ((t % this.cycle) + this.cycle) % this.cycle
  }

  sample(time: number) {
    const t = this.wrap(time)
    return {
      roadTurn: this.track(this.road, t, this.roadStart, roadEase),
      aspect: this.track(this.aspect, t, NAV_STATES[0].aspect, aspectEase),
      distanceIndex: this.step(this.distance, t),
      streetIndex: this.step(this.street, t),
      arrowIndex: this.step(this.arrow, t),
    }
  }

  /** Which state is (becoming) active at time t – used for keyboard stepping. */
  stateAt(time: number) {
    return this.step(this.distance, this.wrap(time))
  }
}
