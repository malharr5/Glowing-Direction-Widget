import { ARROW_SPRING, CITY, DRIVE, GEOMETRY as G, MOTION, NAV_STATES, WIDGET } from '../config/navigation'
import { clamp, Spring } from './easing'
import { arrowGeometry, Camera, depthToY } from './geometry'
import { buildCellBlocks, Route, type Vec } from './route'

export type TextLine = 'distance' | 'street' | 'direction'

export interface EngineStatus {
  playing: boolean
  stateIndex: number
}

export interface TextState {
  distance: number
  street: number
  direction: number
}

type Listener<T> = (v: T) => void

const TAU = Math.PI * 2
const smoothstep = (x: number) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

/**
 * Single requestAnimationFrame loop that owns every continuous value.
 *
 * The vehicle drives a real route through a street grid (see route.ts) and a
 * chase camera follows it, so the kerbs, side streets, glow and route all turn
 * together at junctions. The engine writes SVG/DOM attributes directly; React
 * only re-renders when the instruction text changes.
 */
export class NavEngine {
  private route = new Route()
  private blocks = buildCellBlocks()
  private camera = new Camera()

  /** Route position of the vehicle (ground units). */
  private s = DRIVE.start
  private time = 0
  private motion = 0
  private playing = true
  private raf = 0
  private last = 0
  private reducedMotion = false

  private arrow = new Spring(NAV_STATES[0].turn, ARROW_SPRING.stiffness, ARROW_SPRING.dampingRatio)
  private heading = new Spring(0, MOTION.marker.spring.stiffness, MOTION.marker.spring.dampingRatio)
  private yawRate = 0
  private lastCamHeading = NaN

  private state = 0
  private pending: { index: number; at: number; done: Set<keyof typeof DRIVE.stagger> } | null = null
  private textIdx: TextState = { distance: 0, street: 0, direction: 0 }
  private arrowIdx = 0

  private size = { W: WIDGET.maxWidth, H: WIDGET.height, u: 1 }
  private sizeDirty = true
  private lastBlurred = { glow: '', spill: '' }

  private els = new Map<string, Element>()
  private gradients = new Set<SVGLinearGradientElement>()
  private blurs = new Map<Element, number>()
  private textItems = new Map<HTMLElement, { line: TextLine; width: number; last: string }>()
  private resizeObserver: ResizeObserver | null = null

  private textListeners = new Set<Listener<TextState>>()
  private statusListeners = new Set<Listener<EngineStatus>>()
  private status: EngineStatus = { playing: true, stateIndex: 0 }

  // ── binding ──────────────────────────────────────────────────────────────
  bind = (name: string) => (el: Element | null) => {
    if (el) this.els.set(name, el)
    else this.els.delete(name)
    this.sizeDirty = true
  }
  bindGradient = (el: SVGLinearGradientElement | null) => {
    if (!el) return
    this.gradients.add(el)
    this.sizeDirty = true
    return () => {
      this.gradients.delete(el)
    }
  }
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

  onText(fn: Listener<TextState>) {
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
      for (const [el, item] of this.textItems) {
        item.width = el.offsetWidth
        item.last = ''
      }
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

  /** The widget has one fixed shape (iOS large widget); only its scale follows the viewport. */
  private measure() {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const ratio = WIDGET.heightPt / WIDGET.widthPt
    const W = Math.max(220, Math.min(WIDGET.maxWidth, vw - 40, (vh - 150) / ratio))
    const u = W / WIDGET.base
    this.size = { W, H: W * ratio, u }
    document.documentElement.style.setProperty('--u', `${u}px`)
    for (const [el, units] of this.blurs) el.setAttribute('stdDeviation', (units * u).toFixed(2))
    this.sizeDirty = true
  }

  // ── controls ─────────────────────────────────────────────────────────────
  togglePlay() {
    this.playing = !this.playing
    this.pushStatus()
  }
  restart() {
    this.jump(DRIVE.start)
    this.playing = true
    this.pushStatus()
  }
  /** Jump to the start of the next / previous instruction. */
  stepState(dir: 1 | -1) {
    const n = NAV_STATES.length
    const target = (this.state + dir + n) % n
    const period = this.route.period
    let base = Math.floor(this.s / period) * period
    if (dir === 1 && target === 0) base += period
    if (dir === -1 && target === 2 && this.state === 0) base -= period
    this.jump(base + this.route.stateStart(target))
  }
  /** Debug/testing: put the vehicle at route position s. */
  seek(s: number, { pause = false } = {}) {
    this.jump(s, false)
    if (pause) this.playing = false
    this.pushStatus()
  }
  /** Debug/testing: advance the simulation by dt seconds (for frame-exact captures). */
  advance(dt: number) {
    const was = this.playing
    this.playing = true
    this.tick(dt)
    this.playing = was
  }
  get position() {
    return this.s
  }
  get period() {
    return this.route.period
  }

  private jump(s: number, fade = true) {
    this.s = s
    this.state = this.route.stateAt(s)
    this.pending = null
    this.setText({ distance: this.state, street: this.state, direction: this.state })
    this.arrowIdx = this.state
    this.arrow.set(NAV_STATES[this.state].turn)
    this.lastCamHeading = NaN
    const road = this.els.get('road') as HTMLElement | undefined
    if (fade && road?.animate) road.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: 'ease-out' })
  }

  private setText(next: TextState) {
    const t = this.textIdx
    if (t.distance === next.distance && t.street === next.street && t.direction === next.direction) return
    this.textIdx = next
    for (const fn of this.textListeners) fn(next)
  }

  private pushStatus() {
    const next: EngineStatus = { playing: this.playing, stateIndex: this.state }
    if (next.playing !== this.status.playing || next.stateIndex !== this.status.stateIndex) {
      this.status = next
      for (const fn of this.statusListeners) fn(next)
    }
  }

  // ── frame ────────────────────────────────────────────────────────────────
  private tick(dt: number) {
    const dtPlay = this.playing ? dt : 0
    if (this.playing) {
      // Slow into turns, ease back to cruising speed after them.
      const k = smoothstep(this.route.distanceToTurn(this.s) / DRIVE.easeDistance)
      this.s += (DRIVE.turnSpeed + (DRIVE.speed - DRIVE.turnSpeed) * k) * dt
      this.time += dt
      if (!this.reducedMotion) this.motion += dt
    }

    // Instruction changes, staggered: number, label, street, then the arrow.
    const st = this.route.stateAt(this.s)
    if (st !== this.state) {
      this.state = st
      this.pending = { index: st, at: this.time, done: new Set() }
    }
    if (this.pending) {
      const p = this.pending
      const t = this.time - p.at
      const next = { ...this.textIdx }
      for (const key of Object.keys(DRIVE.stagger) as (keyof typeof DRIVE.stagger)[]) {
        if (p.done.has(key) || t < DRIVE.stagger[key]) continue
        p.done.add(key)
        if (key === 'arrow') this.arrowIdx = p.index
        else next[key] = p.index
      }
      this.setText(next)
      if (p.done.size === Object.keys(DRIVE.stagger).length) this.pending = null
    }

    this.arrow.target = NAV_STATES[this.arrowIdx].turn
    this.arrow.step(this.reducedMotion ? 1 : dtPlay)
    this.pushStatus()
    this.render(dt, dtPlay)
  }

  private render(dt: number, dtPlay: number) {
    const { W, H, u } = this.size
    if (this.sizeDirty) {
      const card = this.els.get('card') as HTMLElement | undefined
      if (card) {
        card.style.width = `${W.toFixed(2)}px`
        card.style.height = `${H.toFixed(2)}px`
      }
      const y1 = depthToY(G.dFar, u).toFixed(2)
      const y2 = depthToY(G.dNear, u).toFixed(2)
      for (const g of this.gradients) {
        g.setAttribute('y1', y1)
        g.setAttribute('y2', y2)
      }
      for (const item of this.textItems.values()) item.last = ''
      this.lastBlurred = { glow: '', spill: '' }
    }

    // ── chase camera ──
    // The camera looks along a chord through the vehicle — from a point behind
    // it to a point ahead — so it starts rotating into a turn just before the
    // vehicle does and settles just after, like a real navigation camera.
    const L = DRIVE.cameraLag
    const v = this.route.pose(this.s)
    const back = this.route.pose(this.s - DRIVE.cameraChord.behind).p
    const front = this.route.pose(this.s + DRIVE.cameraChord.ahead).p
    let fx = front[0] - back[0]
    let fy = front[1] - back[1]
    const fl = Math.hypot(fx, fy) || 1
    fx /= fl
    fy /= fl
    const camHeading = Math.atan2(fx, fy)
    const camPos: Vec = [v.p[0] - fx * L, v.p[1] - fy * L]
    const sway = this.reducedMotion ? 0 : MOTION.camera.sway * Math.sin((TAU * this.motion) / MOTION.camera.swayPeriod)

    if (dtPlay > 0 && Number.isFinite(this.lastCamHeading)) {
      let dh = camHeading - this.lastCamHeading
      dh = Math.atan2(Math.sin(dh), Math.cos(dh))
      const rate = dh / dtPlay
      this.yawRate += (rate - this.yawRate) * Math.min(1, dtPlay * 3)
    } else if (!Number.isFinite(this.lastCamHeading)) this.yawRate = 0
    this.lastCamHeading = camHeading

    const set = (name: string, d: string) => {
      const el = this.els.get(name)
      if (el && el.getAttribute('d') !== d) el.setAttribute('d', d)
    }
    const cam = this.camera
    const s = this.s
    const R = this.route

    // ── blurred layers: drawn without sway (sway applied as a cheap translate) ──
    cam.set(camPos, camHeading, 0, W, u)
    const glow = cam.ribbon(R.sample(s - 0.1, s + 5.2, 0.1), G.glowWidth)
    if (glow !== this.lastBlurred.glow) {
      set('routeGlow', glow)
      this.lastBlurred.glow = glow
    }
    const spill = cam.ribbon(R.sample(s - 0.4, s + 5.2, 0.12), G.spillWidth)
    if (spill !== this.lastBlurred.spill) {
      set('routeSpill', spill)
      this.lastBlurred.spill = spill
    }
    if (this.sizeDirty) {
      set('markerPool', cam.groundEllipse(0, L - 0.05, 0.22, 0.12))
      set('raysDiffuse', this.rayFan(W, u))
    }

    // ── sharp layers, exact projection ──
    cam.set(camPos, camHeading, sway, W, u)
    this.drawCity(camPos)
    set('routeCore', cam.ribbon(R.sample(s - 0.03, s + 5.2, 0.1), G.routeWidth))
    set('routeHighlight', cam.ribbon(R.sample(s + 0.05, s + 4.2, 0.1), 0.026))
    set('routeTail', cam.ribbon(R.sample(s - 1.6, s + 0.03, 0.1), G.tailWidth))
    set('routeTailEdges', this.tailEdges(s))
    const pu = DRIVE.pulses
    let pulses = ''
    const base = -pu.speed * this.motion
    const first = Math.ceil((s + 0.05 - base) / pu.period)
    for (let k = first; ; k++) {
      const p0 = base + k * pu.period
      if (p0 > s + pu.ahead) break
      pulses += cam.ribbon(R.sample(p0, p0 + pu.length, 0.06), pu.width)
    }
    set('routeShimmer', pulses)

    const px = (-sway * 360 * u).toFixed(2)
    for (const name of ['layerSpill', 'layerGlow']) {
      const el = this.els.get(name) as HTMLElement | undefined
      const css = `translate3d(${px}px,0,0)`
      if (el && el.style.transform !== css) el.style.transform = css
    }
    const rays = this.els.get('layerRays') as HTMLElement | undefined
    if (rays) {
      const rot = clamp(-this.yawRate * MOTION.rayTurnFactor, -10, 10)
      rays.style.transformOrigin = `${cam.vanishX.toFixed(1)}px ${depthToY(0, u).toFixed(1)}px`
      rays.style.transform = `translate3d(${(-sway * 420 * u).toFixed(2)}px,0,0) rotate(${rot.toFixed(3)}deg)`
    }
    const haze = this.els.get('haze') as HTMLElement | undefined
    if (haze) haze.style.transform = `translate3d(${(cam.vanishX - sway * 160 * u - this.yawRate * 40 * u).toFixed(2)}px,0,0)`

    this.placeMarker(u, dt, camHeading, sway)
    this.placeHeader(W, u)
    this.renderArrow()
    this.sizeDirty = false
  }

  /** Kerbs, building lines and block fills of the grid cells around the camera. */
  private drawCity(camPos: Vec) {
    const cam = this.camera
    const ci = Math.floor(camPos[0] / CITY.cellX)
    const cj = Math.floor(camPos[1] / CITY.cellY)
    let kerbs = ''
    let buildings = ''
    let fills = ''
    for (let i = ci - 2; i <= ci + 2; i++) {
      for (let j = cj - 2; j <= cj + 2; j++) {
        const ox = i * CITY.cellX
        const oy = j * CITY.cellY
        for (const b of this.blocks) {
          const bounds = [b.bounds[0] + ox, b.bounds[1] + oy, b.bounds[2] + ox, b.bounds[3] + oy] as const
          if (!cam.visible(bounds)) continue
          const move = (pts: Vec[]) => pts.map((p) => [p[0] + ox, p[1] + oy] as Vec)
          kerbs += cam.line(move(b.kerb), CITY.lineWidth, true)
          if (b.building) {
            const bl = move(b.building)
            buildings += cam.line(bl, CITY.lineWidth * 0.9, true)
            fills += cam.fill(bl)
          }
        }
      }
    }
    const set = (name: string, d: string) => this.els.get(name)?.setAttribute('d', d)
    set('kerbs', kerbs)
    set('buildingLines', buildings)
    set('blockFill', fills)
  }

  private tailEdges(s: number) {
    const pts = this.route.sample(s - 1.6, s - 0.02, 0.2)
    const half = G.tailWidth / 2
    const side = (sign: number) =>
      pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)]
        const b = pts[Math.min(pts.length - 1, i + 1)]
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        return [p[0] + sign * ((b[1] - a[1]) / l) * half, p[1] - sign * ((b[0] - a[0]) / l) * half] as Vec
      })
    return this.camera.line(side(1), 0.008) + this.camera.line(side(-1), 0.008)
  }

  /** Soft reflective rays fanning from the vanishing point (screen space). */
  private rayFan(W: number, u: number) {
    const vx = W / 2 + G.vanishX * u
    const vy = depthToY(0, u)
    const reach = 900 * u
    const rays: [number, number][] = [
      [-62, 7],
      [-40, 5],
      [-23, 3.2],
      [23, 3.2],
      [40, 5],
      [62, 7],
    ]
    return rays
      .map(([deg, spread]) => {
        const a1 = ((deg - spread) * Math.PI) / 180
        const a2 = ((deg + spread) * Math.PI) / 180
        const p = (a: number) => `${(vx + Math.sin(a) * reach).toFixed(1)} ${(vy + Math.cos(a) * reach).toFixed(1)}`
        return `M${vx.toFixed(1)} ${vy.toFixed(1)}L${p(a1)}L${p(a2)}Z`
      })
      .join('')
  }

  /**
   * The marker is the vehicle: it sits on the route at its ground position,
   * floats very slightly, surges gently, and turns with the road — its
   * orientation is the vehicle's heading relative to the camera.
   */
  private placeMarker(u: number, dt: number, camHeading: number, sway: number) {
    const marker = this.els.get('marker') as HTMLElement | undefined
    if (!marker) return
    const M = MOTION.marker
    const still = this.reducedMotion
    const L = DRIVE.cameraLag
    const surge = still ? 0 : M.surge * Math.sin((TAU * this.motion) / M.surgePeriod + 0.8)
    const Z = L * (1 - surge)
    const [bx, by] = this.camera.project([0, Z])
    const liftNorm = still ? 0 : 0.5 - 0.5 * Math.cos((TAU * this.motion) / M.liftPeriod)
    const lift = M.lift * liftNorm * u
    const scale = L / Z

    const ahead = this.route.pose(this.s + M.lookAhead).h
    let rel = ahead - camHeading
    rel = Math.atan2(Math.sin(rel), Math.cos(rel))
    this.heading.target = clamp(((rel * 180) / Math.PI) * M.headingFactor, -M.maxHeading, M.maxHeading)
    this.heading.step(this.playing ? dt : 0)
    const h = this.heading.x

    const w = G.marker.width * u
    const hgt = G.marker.height * u
    marker.style.transform =
      `translate3d(${(bx - w / 2).toFixed(2)}px,${(by - hgt - lift).toFixed(2)}px,0) ` +
      `perspective(${(600 * u).toFixed(0)}px) rotateX(${M.tilt}deg) rotateY(${(h * M.yaw).toFixed(3)}deg) rotate(${h.toFixed(3)}deg) scale(${scale.toFixed(4)})`

    const pool = this.els.get('layerPool') as HTMLElement | undefined
    if (pool) {
      const [, py0] = this.camera.project([0, L])
      pool.style.transform = `translate3d(${(-sway * 438 * u).toFixed(2)}px,${(by - py0).toFixed(2)}px,0)`
      pool.style.opacity = (0.24 - 0.07 * liftNorm).toFixed(3)
    }

    // Each route pulse arriving under the marker briefly lifts its halo.
    const halo = this.els.get('markerHalo') as HTMLElement | undefined
    if (halo) {
      const pu = DRIVE.pulses
      const rel = (((this.s + pu.speed * this.motion) % pu.period) + pu.period) % pu.period
      const bump = still ? 0 : Math.exp(-((rel / pu.period - 0.15) ** 2) / 0.01)
      halo.style.opacity = (0.3 + 0.12 * bump).toFixed(3)
    }
  }

  /** Header: distance and street left-aligned; the direction label right-aligned in its pill. */
  private placeHeader(W: number, u: number) {
    const H = G.header
    const panelRight = W - H.inset * u
    const pillRight = panelRight - H.padding * u
    let pillWidth = 0
    let newestDirection: HTMLElement | null = null
    for (const [el, item] of this.textItems) if (item.line === 'direction') newestDirection = el
    if (newestDirection) pillWidth = (this.textItems.get(newestDirection)?.width ?? 0) + 2 * H.pill.padX * u
    const pill = this.els.get('pill') as HTMLElement | undefined
    if (pill && pillWidth > 0) {
      const css = `${pillWidth.toFixed(2)}px`
      if (pill.style.width !== css) pill.style.width = css
    }
    const left = H.textLeft * u
    for (const [el, item] of this.textItems) {
      let x = left
      let limit = panelRight - H.padding * u
      if (item.line === 'direction') x = pillRight - H.pill.padX * u - item.width
      if (item.line === 'distance') limit = pillRight - pillWidth - 12 * u
      const fit = item.line === 'direction' ? 1 : Math.min(1, (limit - x) / Math.max(1, item.width))
      const css = `translate3d(${x.toFixed(2)}px,0,0) scale(${fit.toFixed(4)})`
      if (css !== item.last) {
        el.style.transform = css
        item.last = css
      }
    }
  }

  private lastTheta = NaN
  private renderArrow() {
    const theta = (this.arrow.x * Math.PI) / 2
    if (Math.abs(theta - this.lastTheta) <= 1e-4) return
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
    this.lastTheta = theta
  }
}
