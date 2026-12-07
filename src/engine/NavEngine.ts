import { ARROW_SPRING, EASING, GEOMETRY as G, NAV_STATES, UI_TIMING } from '../config/navigation'
import { arrowGeometry, depthToY, RoadCamera } from './geometry'
import { clamp, cubicBezier, lerp, Spring } from './easing'
import { Timeline } from './timeline'

export type TextLine = 'distance' | 'street'

export interface EngineStatus {
  playing: boolean
  /** Aspect the card is heading to (1 or 4/3). */
  aspectTarget: number
  manualAspect: boolean
  stateIndex: number
}

type Listener<T> = (v: T) => void

const blendEase = cubicBezier(EASING.blend)
const aspectEase = cubicBezier(EASING.aspect)
const LANDSCAPE = 4 / 3

interface Tween {
  from: number
  to: number
  start: number
  duration: number
}

/**
 * Single requestAnimationFrame loop that owns every continuous value.
 * It writes straight to DOM/SVG attributes; React only re-renders when the
 * instruction text changes (3 times per loop) or a control state flips.
 */
export class NavEngine {
  readonly timeline = new Timeline()
  private time = 0
  private clock = 0
  private playing = true
  private raf = 0
  private last = 0

  private reducedMotion = false
  private arrow = new Spring(NAV_STATES[0].turn, ARROW_SPRING.stiffness, ARROW_SPRING.dampingRatio)
  private arrowFree = false

  private manualAspect: Tween | null = null
  private seekBlend: { road: number; aspect: number; start: number } | null = null

  private camera = new RoadCamera()
  private size = { S: 452, u: 1 }
  private shown = { turn: NaN, width: NaN, u: NaN, theta: NaN, aspect: NaN }
  private textIdx = { distance: 0, street: 0 }

  private els = new Map<string, Element>()
  private gradients = new Set<SVGLinearGradientElement>()
  private textItems = new Map<HTMLElement, { line: TextLine; width: number; last: string }>()
  private resizeObserver: ResizeObserver | null = null

  private textListeners = new Set<Listener<typeof this.textIdx>>()
  private statusListeners = new Set<Listener<EngineStatus>>()
  private status: EngineStatus = { playing: true, aspectTarget: 1, manualAspect: false, stateIndex: 0 }

  // ── binding ──────────────────────────────────────────────────────────────
  bind = (name: string) => (el: Element | null) => {
    if (el) this.els.set(name, el)
    else this.els.delete(name)
    this.invalidate()
  }
  bindGradient = (el: SVGLinearGradientElement | null) => {
    if (!el) return
    this.gradients.add(el)
    this.invalidate()
    return () => {
      this.gradients.delete(el)
    }
  }
  bindText = (line: TextLine) => (el: HTMLElement | null) => {
    if (!el) return
    this.textItems.set(el, { line, width: el.offsetWidth, last: '' })
    this.resizeObserver?.observe(el)
    return () => {
      this.textItems.delete(el)
      this.resizeObserver?.unobserve(el)
    }
  }

  onText(fn: Listener<typeof this.textIdx>) {
    this.textListeners.add(fn)
    return () => void this.textListeners.delete(fn)
  }
  onStatus(fn: Listener<EngineStatus>) {
    this.statusListeners.add(fn)
    fn(this.status)
    return () => void this.statusListeners.delete(fn)
  }
  get text() {
    return this.textIdx
  }

  // ── lifecycle ────────────────────────────────────────────────────────────
  start() {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const applyMotion = () => {
      this.reducedMotion = mq.matches
      this.arrow = Object.assign(new Spring(this.arrow.x, mq.matches ? 260 : ARROW_SPRING.stiffness, mq.matches ? 1 : ARROW_SPRING.dampingRatio), {
        target: this.arrow.target,
      })
    }
    applyMotion()
    mq.addEventListener('change', applyMotion)

    this.resizeObserver = new ResizeObserver((entries) => {
      for (const e of entries) {
        const item = this.textItems.get(e.target as HTMLElement)
        if (item) {
          item.width = (e.target as HTMLElement).offsetWidth
          item.last = ''
        }
      }
    })
    for (const el of this.textItems.keys()) this.resizeObserver.observe(el)
    const onResize = () => this.measure()
    window.addEventListener('resize', onResize)
    this.measure()
    void document.fonts?.ready.then(() => {
      for (const [el, item] of this.textItems) item.width = el.offsetWidth
      this.invalidate()
    })

    this.last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000)
      this.last = now
      this.tick(dt)
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(this.raf)
      window.removeEventListener('resize', onResize)
      mq.removeEventListener('change', applyMotion)
      this.resizeObserver?.disconnect()
    }
  }

  private measure() {
    const vw = window.innerWidth
    const vh = window.innerHeight
    // The card keeps its height in both compositions; size it so the 4:3
    // layout always fits beside the controls.
    const S = Math.max(200, Math.min(G.base, (vw - 40) / LANDSCAPE, vh - 190))
    this.size = { S, u: S / G.base }
    document.documentElement.style.setProperty('--u', `${this.size.u}px`)
    this.invalidate()
  }

  private invalidate() {
    this.shown.width = NaN
    this.shown.theta = NaN
    for (const item of this.textItems.values()) item.last = ''
  }

  // ── controls ─────────────────────────────────────────────────────────────
  togglePlay() {
    this.playing = !this.playing
    this.pushStatus()
  }
  restart() {
    this.captureBlend()
    this.time = 0
    this.manualAspect = null
    this.playing = true
    this.arrowFree = true
    this.pushStatus()
  }
  /** Jump to the transition into the next / previous state. */
  stepState(dir: 1 | -1) {
    const n = NAV_STATES.length
    const current = this.timeline.stateAt(this.time)
    const target = (current + dir + n) % n
    this.captureBlend()
    this.time = this.timeline.transitionStart[target]
    this.arrowFree = true
    this.pushStatus()
  }
  /** Debug/testing: jump the timeline to an absolute time (seconds). */
  seek(time: number, { pause = false, instant = false } = {}) {
    if (!instant) this.captureBlend()
    this.time = time
    if (instant) {
      this.seekBlend = null
      this.arrow.set(NAV_STATES[this.timeline.sample(time).arrowIndex].turn)
    }
    if (pause) this.playing = false
    this.arrowFree = true
    this.pushStatus()
  }
  get currentTime() {
    return this.time
  }
  setAspect(target: number) {
    const current = this.currentAspect()
    this.manualAspect = { from: current, to: target, start: this.clock, duration: this.reducedMotion ? 0.25 : UI_TIMING.manualAspect }
    this.pushStatus()
  }

  private captureBlend() {
    this.seekBlend = { road: this.shown.turn || 0, aspect: this.currentAspect(), start: this.clock }
  }

  private currentAspect() {
    return Number.isFinite(this.shown.aspect) ? this.shown.aspect : 1
  }

  private pushStatus() {
    const s = this.timeline.sample(this.time)
    const next: EngineStatus = {
      playing: this.playing,
      aspectTarget: this.manualAspect ? this.manualAspect.to : NAV_STATES[this.timeline.stateAt(this.time)].aspect,
      manualAspect: !!this.manualAspect,
      stateIndex: s.distanceIndex,
    }
    const prev = this.status
    if (
      prev.playing !== next.playing ||
      prev.aspectTarget !== next.aspectTarget ||
      prev.manualAspect !== next.manualAspect ||
      prev.stateIndex !== next.stateIndex
    ) {
      this.status = next
      for (const fn of this.statusListeners) fn(next)
    }
  }

  // ── frame ────────────────────────────────────────────────────────────────
  private tick(dt: number) {
    this.clock += dt
    if (this.playing) this.time += dt
    const sample = this.timeline.sample(this.time)

    // Continuous values (with a short blend after seeks so nothing jumps).
    let turn = sample.roadTurn
    let aspect = sample.aspect
    if (this.seekBlend) {
      const k = (this.clock - this.seekBlend.start) / UI_TIMING.seekBlend
      if (k >= 1) this.seekBlend = null
      else {
        const e = blendEase(k)
        turn = lerp(this.seekBlend.road, turn, e)
        aspect = lerp(this.seekBlend.aspect, aspect, e)
      }
    }
    if (this.manualAspect) {
      const m = this.manualAspect
      const k = m.duration > 0 ? clamp((this.clock - m.start) / m.duration) : 1
      aspect = lerp(m.from, m.to, aspectEase(k))
    }

    // Arrow spring: frozen while paused unless the user just seeked.
    this.arrow.target = NAV_STATES[sample.arrowIndex].turn
    if (this.playing || this.arrowFree) this.arrow.step(dt)
    if (this.arrow.settled) this.arrowFree = false

    // Discrete text changes → React.
    if (sample.distanceIndex !== this.textIdx.distance || sample.streetIndex !== this.textIdx.street) {
      this.textIdx = { distance: sample.distanceIndex, street: sample.streetIndex }
      for (const fn of this.textListeners) fn(this.textIdx)
    }
    this.pushStatus()
    this.render(turn, aspect)
  }

  private render(turn: number, aspect: number) {
    const { S, u } = this.size
    const W = S * aspect
    const shown = this.shown
    const sizeChanged = !(Math.abs(W - shown.width) <= 0.01) || u !== shown.u

    if (sizeChanged) {
      const card = this.els.get('card') as HTMLElement | undefined
      if (card) {
        card.style.width = `${W.toFixed(2)}px`
        card.style.height = `${S.toFixed(2)}px`
      }
    }

    // Road geometry: rebuilt only when curvature or size changes.
    if (sizeChanged || !(Math.abs(turn - shown.turn) <= 1e-4)) {
      this.camera.update({ width: W, height: S, u, turn })
      this.drawRoad(u)
    }

    // Arrow morph.
    const theta = (this.arrow.x * Math.PI) / 2
    if (!(Math.abs(theta - shown.theta) <= 1e-4)) {
      const g = arrowGeometry(theta)
      this.els.get('arrowStem')?.setAttribute('d', g.stem)
      this.els.get('arrowHead')?.setAttribute('d', g.head)
      const grad = this.els.get('arrowGradient')
      if (grad) {
        grad.setAttribute('x1', String(g.gradient.x1))
        grad.setAttribute('y1', String(g.gradient.y1))
        grad.setAttribute('x2', String(g.gradient.x2))
        grad.setAttribute('y2', String(g.gradient.y2))
      }
      shown.theta = theta
    }

    // Header text: centred in the square, left-aligned next to the arrow in 4:3.
    const p = clamp((aspect - 1) / (LANDSCAPE - 1))
    const right = W - G.textRightMargin * u
    for (const [el, item] of this.textItems) {
      const w = item.width
      const centred = Math.max(W / 2 + G.textCenterOffset * u - w / 2, G.textMinLeft * u)
      const x = lerp(centred, G.textLeftLandscape * u, p)
      const fit = Math.min(1, (right - x) / Math.max(1, w))
      const css = `translate3d(${x.toFixed(2)}px,0,0) scale(${fit.toFixed(4)})`
      if (css !== item.last) {
        el.style.transform = css
        item.last = css
      }
    }

    shown.width = W
    shown.u = u
    shown.turn = turn
    shown.aspect = aspect
  }

  private drawRoad(u: number) {
    const cam = this.camera
    const set = (name: string, d: string) => this.els.get(name)?.setAttribute('d', d)

    set('lanes', G.lanes.map((a) => cam.ribbon(a, G.laneWidth, 228, G.dNear, 28)).join(''))
    set('routeSpill', cam.ribbon(G.routeX, G.spillWidth, G.dFar, G.dRouteEnd + 40))
    set('routeGlow', cam.ribbon(G.routeX, G.glowWidth, G.dFar, G.dRouteEnd + 10))
    const core = cam.ribbon(G.routeX, G.routeWidth, G.dFar, G.dRouteEnd)
    set('routeCore', core)
    set('routeShimmer', core)
    set('routeTail', cam.ribbon(G.routeX, G.tailWidth, G.dTailStart, G.dNear, 6))
    set(
      'routeTailEdges',
      cam.line(G.routeX - G.tailWidth / 2, G.dTailStart, G.dNear) + cam.line(G.routeX + G.tailWidth / 2, G.dTailStart, G.dNear),
    )

    // Depth-keyed gradients share one mapping: y1 = dFar, y2 = dNear.
    const y1 = depthToY(G.dFar, u).toFixed(2)
    const y2 = depthToY(G.dNear, u).toFixed(2)
    for (const g of this.gradients) {
      g.setAttribute('y1', y1)
      g.setAttribute('y2', y2)
    }

    // Marker rides on the route centre (curvature starts ahead of it).
    const marker = this.els.get('marker') as HTMLElement | undefined
    if (marker) {
      const [mx] = cam.routePoint(G.marker.baseY - G.horizonY)
      marker.style.transform = `translate3d(${(mx - (G.marker.width / 2) * u).toFixed(2)}px, ${(G.marker.tipY * u).toFixed(2)}px, 0)`
    }
  }
}
