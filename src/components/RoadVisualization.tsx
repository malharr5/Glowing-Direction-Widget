import { useEngine } from '../engine/EngineContext'
import { depthOffset as o } from '../engine/depth'
import { GlowingRoute } from './GlowingRoute'
import { SvgBlur } from './SvgBlur'
import styles from './RoadVisualization.module.css'

/**
 * Perspective road, back to front:
 *   haze at the vanishing point → diffuse reflective rays (blurred) →
 *   lane markings with travelling glints + narrow silver edge highlights →
 *   the glowing route and marker.
 * Paths are written by the engine; this component only declares the layers.
 */
export function RoadVisualization() {
  const engine = useEngine()
  const g = engine.bindGradient
  return (
    <div className={styles.road} aria-hidden="true">
      <div className={styles.hazeTrack} ref={engine.bind('haze')}>
        <div className={styles.haze} />
      </div>

      <svg className={`${styles.layer} ${styles.rays}`} ref={engine.bind('layerRays')}>
        <defs>
          <SvgBlur id="blur-rays" units={13} />
          <linearGradient id="ray-diffuse" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(175)} stopColor="#d8d8da" stopOpacity="0" />
            <stop offset={o(300)} stopColor="#d8d8da" stopOpacity="0.035" />
            <stop offset={o(420)} stopColor="#e2e2e4" stopOpacity="0.06" />
            <stop offset={o(540)} stopColor="#e2e2e4" stopOpacity="0.075" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('raysDiffuse')} fill="url(#ray-diffuse)" filter="url(#blur-rays)" />
      </svg>

      <svg className={styles.layer}>
        <defs>
          <linearGradient id="lane-fade" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(228)} stopColor="#fff" stopOpacity="0" />
            <stop offset={o(252)} stopColor="#fff" stopOpacity="0" />
            <stop offset={o(285)} stopColor="#fff" stopOpacity="0.036" />
            <stop offset={o(385)} stopColor="#fff" stopOpacity="0.088" />
            <stop offset={o(491)} stopColor="#fff" stopOpacity="0.138" />
            <stop offset={o(540)} stopColor="#fff" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="lane-glint" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(240)} stopColor="#f2f2f4" stopOpacity="0" />
            <stop offset={o(300)} stopColor="#f2f2f4" stopOpacity="0.05" />
            <stop offset={o(430)} stopColor="#f2f2f4" stopOpacity="0.09" />
            <stop offset={o(540)} stopColor="#f2f2f4" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="ray-sharp" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(250)} stopColor="#e8e8ea" stopOpacity="0" />
            <stop offset={o(380)} stopColor="#e8e8ea" stopOpacity="0.07" />
            <stop offset={o(540)} stopColor="#e8e8ea" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('raysSharp')} fill="url(#ray-sharp)" />
        <path ref={engine.bind('lanes')} fill="url(#lane-fade)" />
        <path ref={engine.bind('laneGlints')} fill="url(#lane-glint)" />
      </svg>
      <GlowingRoute />
    </div>
  )
}
