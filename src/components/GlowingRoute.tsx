import { useEngine } from '../engine/EngineContext'
import { depthOffset as o } from '../engine/depth'
import { NavigationMarker } from './NavigationMarker'
import { SvgBlur } from './SvgBlur'
import styles from './GlowingRoute.module.css'

/**
 * Orange route in layered light, each blurred layer its own SVG so blur and
 * the slow "breathing" stay compositor-friendly:
 *   spill (wide, very soft) → light pool under the marker → glow (halo) →
 *   core (bright ribbon + centre highlight) → travelling pulses.
 * Below the marker the travelled route continues as a grey tail.
 */
export function GlowingRoute() {
  const engine = useEngine()
  const g = engine.bindGradient
  return (
    <>
      <svg className={`${styles.layer} ${styles.spill}`} ref={engine.bind('layerSpill')}>
        <defs>
          <SvgBlur id="blur-spill" units={30} />
          <linearGradient id="route-spill" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(205)} stopColor="#f07a28" stopOpacity="0" />
            <stop offset={o(300)} stopColor="#f07a28" stopOpacity="0.55" />
            <stop offset={o(410)} stopColor="#f59440" stopOpacity="1" />
            <stop offset={o(480)} stopColor="#f59440" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('routeSpill')} fill="url(#route-spill)" filter="url(#blur-spill)" />
      </svg>

      <svg className={`${styles.layer} ${styles.pool}`} ref={engine.bind('layerPool')}>
        <defs>
          <SvgBlur id="blur-pool" units={15} />
        </defs>
        <path ref={engine.bind('markerPool')} fill="#ff9640" filter="url(#blur-pool)" />
      </svg>

      <svg className={`${styles.layer} ${styles.glow}`} ref={engine.bind('layerGlow')}>
        <defs>
          <SvgBlur id="blur-glow" units={9} />
          <linearGradient id="route-glow" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(190)} stopColor="#f2802e" stopOpacity="0" />
            <stop offset={o(250)} stopColor="#f2802e" stopOpacity="0.45" />
            <stop offset={o(300)} stopColor="#f58a33" stopOpacity="0.85" />
            <stop offset={o(360)} stopColor="#ffb350" stopOpacity="0.92" />
            <stop offset={o(440)} stopColor="#ffc56c" stopOpacity="0.85" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('routeGlow')} fill="url(#route-glow)" filter="url(#blur-glow)" />
      </svg>

      <svg className={styles.layer}>
        <defs>
          <linearGradient id="route-core" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(196)} stopColor="#ee7a2c" stopOpacity="0" />
            <stop offset={o(215)} stopColor="#ee7a2c" stopOpacity="0.13" />
            <stop offset={o(235)} stopColor="#ee7c2e" stopOpacity="0.36" />
            <stop offset={o(255)} stopColor="#ef7f31" stopOpacity="0.64" />
            <stop offset={o(278)} stopColor="#ef8535" stopOpacity="0.95" />
            <stop offset={o(290)} stopColor="#ef8a39" />
            <stop offset={o(316)} stopColor="#f3ae44" />
            <stop offset={o(345)} stopColor="#f8d752" />
            <stop offset={o(366)} stopColor="#fdf2a8" />
            <stop offset={o(392)} stopColor="#ffffff" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('routeCore')} fill="url(#route-core)" />

      </svg>

      <svg className={`${styles.layer} ${styles.shimmer}`}>
        <defs>
          <linearGradient id="route-shimmer" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(200)} stopColor="#ffe9b8" stopOpacity="0" />
            <stop offset={o(260)} stopColor="#ffe9b8" stopOpacity="0.85" />
            <stop offset={o(350)} stopColor="#fff4d8" stopOpacity="1" />
            <stop offset={o(400)} stopColor="#fff4d8" stopOpacity="0.6" />
          </linearGradient>
        </defs>
        <defs>
          <linearGradient id="route-highlight" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(205)} stopColor="#ffe2a8" stopOpacity="0" />
            <stop offset={o(290)} stopColor="#ffe2a8" stopOpacity="0.14" />
            <stop offset={o(370)} stopColor="#fff6d8" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('routeHighlight')} fill="url(#route-highlight)" />
        <defs>
          <SvgBlur id="blur-pulse" units={3} />
        </defs>
        <path ref={engine.bind('routeShimmer')} fill="url(#route-shimmer)" filter="url(#blur-pulse)" />
      </svg>

      <svg className={styles.layer}>
        <defs>
          <linearGradient id="route-tail" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(425)} stopColor="#a08e7c" />
            <stop offset={o(448)} stopColor="#948476" />
            <stop offset={o(491)} stopColor="#686360" />
            <stop offset={o(540)} stopColor="#5a5755" />
          </linearGradient>
          <linearGradient id="route-tail-edge" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(430)} stopColor="#ff9a40" stopOpacity="0.95" />
            <stop offset={o(491)} stopColor="#ff9a40" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('routeTail')} fill="url(#route-tail)" />
        <path ref={engine.bind('routeTailEdges')} fill="none" stroke="url(#route-tail-edge)" className={styles.edge} />
      </svg>

      <NavigationMarker />
    </>
  )
}
