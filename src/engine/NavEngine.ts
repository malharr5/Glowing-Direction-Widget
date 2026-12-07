import { ARROW_SPRING, EASING, GEOMETRY as G, MOTION, NAV_STATES, UI_TIMING } from '../config/navigation'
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
  /** Distance travelled (ground units) and the clock of the ambient motion. */
  private travel = 0
  private motion = 0
  private heading = new Spring(0, MOTION.marker.spring.stiffness, MOTION.marker.spring.dampingRatio)
  /** Camera position the blurred (rarely rebuilt) layers were last drawn with. */
  private built = { camX: 0, poolX: 0, poolY: 0 }
  private dynamicKey = ''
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
  private blurs = new Map<Element, number>()
  bindBlur = (units: number) => (el: SVGFEGaussianBlurElement | null) => {
    if (!el) return
    this.blurs.set(el, units)
    el.setAttribute('stdDeviation', (units * this.size.u).toFixed(2))
    return () => {
      this.blurs.delete(el)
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
    for (const [el, units] of this.blurs) el.setAttribute('stdDeviation', (units * this.size.u).toFixed(2))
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
    if (this.playing) {
      this.time += dt
      if (!this.reducedMotion) {
        this.motion += dt
        this.travel += MOTION.speed * dt
      }
    }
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
    this.render(turn, aspect, dt)
  }

  private render(turn: number, aspect: number, dt: number) {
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

    // Camera: a barely perceptible lateral sway plus a drift towards the turn.
    const TAU = Math.PI * 2
    const cam = MOTION.camera
    const camX = (this.reducedMotion ? 0 : cam.sway * Math.sin((TAU * this.motion) / cam.swayPeriod)) + cam.turnDrift * turn
    this.camera.update({ width: W, height: S, u, turn, camX })

    // Blurred layers are expensive to re-rasterise, so they are rebuilt only
    // when the road shape or size changes; camera sway moves them as a
    // compositor-only translate instead.
    const turnChanged = !(Math.abs(turn - shown.turn) <= 1e-4)
    if (sizeChanged || turnChanged) this.drawBlurredLayers(u, camX)

    // Sharp, moving layers are rebuilt whenever anything moved.
    const key = `${W.toFixed(2)}|${u}|${turn.toFixed(5)}|${camX.toFixed(5)}|${this.travel.toFixed(4)}|${this.motion.toFixed(3)}`
    if (key !== this.dynamicKey) {
      this.dynamicKey = key
      this.drawDynamicLayers(u, camX)
    }
    this.placeMarker(u, dt)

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

  /** Soft layers (blurred via CSS): glow, spill, diffuse rays, light pool. */
  private drawBlurredLayers(u: number, camX: number) {
    const cam = this.camera
    const set = (name: string, d: string) => this.els.get(name)?.setAttribute('d', d)
    set('routeSpill', cam.ribbon(G.routeX, G.spillWidth, G.dFar, G.dRouteEnd + 40))
    set('routeGlow', cam.ribbon(G.routeX, G.glowWidth, G.dFar, G.dRouteEnd + 10))
    set('raysDiffuse', MOTION.rays.map(([a, w]) => cam.ribbon(a, w, 175, G.dNear, 24)).join(''))
    const dPool = G.marker.baseY - G.horizonY - 16
    set('markerPool', cam.groundEllipse(G.focal / dPool, G.routeX, 0.22, 0.12))
    const [px, py] = cam.routePoint(G.marker.baseY - G.horizonY)
    this.built = { camX, poolX: px, poolY: py }

    // Depth-keyed gradients share one mapping: y1 = dFar, y2 = dNear.
    const y1 = depthToY(G.dFar, u).toFixed(2)
    const y2 = depthToY(G.dNear, u).toFixed(2)
    for (const g of this.gradients) {
      g.setAttribute('y1', y1)
      g.setAttribute('y2', y2)
    }
  }

  /** Crisp layers rebuilt every moving frame: lanes, glints, route, pulses, tail. */
  private drawDynamicLayers(u: number, camX: number) {
    const cam = this.camera
    const set = (name: string, d: string) => this.els.get(name)?.setAttribute('d', d)
    const M = MOTION

    set('lanes', G.lanes.map((a) => cam.ribbon(a, G.laneWidth, 228, G.dNear, 28)).join(''))
    const gl = M.glints
    set(
      'laneGlints',
      gl.lanes.map((a, i) => cam.segments(a, G.laneWidth, gl.period, gl.length, this.travel + i * 0.29, gl.zMin, gl.zMax)).join(''),
    )
    set('raysSharp', M.highlights.map((a) => cam.ribbon(a, M.highlightWidth, 250, G.dNear, 24)).join(''))

    set('routeCore', cam.ribbon(G.routeX, G.routeWidth, G.dFar, G.dRouteEnd))
    set('routeHighlight', cam.ribbon(G.routeX, 0.026, 205, G.dRouteEnd, 28))
    const pu = M.pulses
    set('routeShimmer', cam.segments(G.routeX, pu.width, pu.period, pu.length, this.travel, pu.zMin, pu.zMax, 6))
    set('routeTail', cam.ribbon(G.routeX, G.tailWidth, G.dTailStart, G.dNear, 6))
    set(
      'routeTailEdges',
      cam.line(G.routeX - G.tailWidth / 2, G.dTailStart, G.dNear) + cam.line(G.routeX + G.tailWidth / 2, G.dTailStart, G.dNear),
    )

    // Parallax for the blurred layers: shift them by how far the camera moved
    // since they were drawn, scaled by each layer's typical depth.
    const dc = this.built.camX - camX
    const shift = (name: string, depth: number) => {
      const el = this.els.get(name) as HTMLElement | undefined
      // Quarter-pixel steps: invisible on soft layers, and fewer layer updates.
      const css = `translate3d(${(Math.round(dc * depth * u * 4) / 4).toFixed(2)}px,0,0)`
      if (el && el.style.transform !== css) el.style.transform = css
    }
    shift('layerSpill', 360)
    shift('layerGlow', 330)
    shift('layerRays', 400)

    const haze = this.els.get('haze') as HTMLElement | undefined
    if (haze) haze.style.transform = `translate3d(${(cam.vanishX - camX * 160 * u).toFixed(2)}px,0,0)`
  }

  /**
   * The marker is the vehicle: it rides on the route at its ground position,
   * floats a few units above the road, surges gently forward and back (its
   * size follows the perspective), and turns towards the curve ahead.
   */
  private placeMarker(u: number, dt: number) {
    const marker = this.els.get('marker') as HTMLElement | undefined
    if (!marker) return
    const M = MOTION.marker
    const TAU = Math.PI * 2
    const still = this.reducedMotion
    const d0 = G.marker.baseY - G.horizonY
    const surge = still ? 0 : M.surge * Math.sin((TAU * this.motion) / M.surgePeriod + 0.8)
    const d = d0 * (1 + surge)
    const [bx, by] = this.camera.routePoint(d)
    const liftNorm = still ? 0 : 0.5 - 0.5 * Math.cos((TAU * this.motion) / M.liftPeriod)
    const lift = M.lift * liftNorm * u
    const scale = d / d0

    // Orientation from the route a little way ahead.
    const [ax, ay] = this.camera.routePoint(M.lookAheadD)
    const raw = (Math.atan2(ax - bx, by - ay) * 180) / Math.PI
    this.heading.target = clamp(raw * M.headingFactor, -M.maxHeading, M.maxHeading)
    if (this.playing || this.arrowFree || !Number.isFinite(this.shown.width)) this.heading.step(dt)
    const h = this.heading.x

    const w = G.marker.width * u
    const hgt = G.marker.height * u
    marker.style.transform =
      `translate3d(${(bx - w / 2).toFixed(2)}px,${(by - hgt - lift).toFixed(2)}px,0) ` +
      `perspective(${(600 * u).toFixed(0)}px) rotateY(${(h * M.yaw).toFixed(3)}deg) rotate(${h.toFixed(3)}deg) scale(${scale.toFixed(4)})`

    // Light pool on the road under the marker: follows it, brightest when the
    // marker sits lowest, so it always reads as touching the road.
    const pool = this.els.get('layerPool') as HTMLElement | undefined
    if (pool) {
      pool.style.transform = `translate3d(${(bx - this.built.poolX).toFixed(2)}px,${(by - this.built.poolY).toFixed(2)}px,0)`
      pool.style.opacity = (0.22 - 0.07 * liftNorm).toFixed(3)
    }

    // Each route pulse arriving under the marker briefly lifts its halo.
    const halo = this.els.get('markerHalo') as HTMLElement | undefined
    if (halo) {
      const pu = MOTION.pulses
      const phase = ((((this.travel - 1.32) % pu.period) + pu.period) % pu.period) / pu.period
      const bump = still ? 0 : Math.exp(-((phase - 0.5) ** 2) / 0.012)
      halo.style.opacity = (0.3 + 0.12 * bump).toFixed(3)
    }
  }
}
