import { useEngine } from '../engine/EngineContext'
import { depthOffset as o } from '../engine/depth'
import { GlowingRoute } from './GlowingRoute'
import { SvgBlur } from './SvgBlur'
import styles from './RoadVisualization.module.css'

/**
 * Street environment, back to front:
 *   haze at the vanishing point → soft reflective rays → city blocks (darker
 *   interiors, building lines, kerbs with rounded corners at every junction) →
 *   the glowing route and marker.
 * All geometry is written by the engine; this component only declares layers.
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
          <SvgBlur id="blur-rays" units={16} />
          <linearGradient id="ray-diffuse" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(170)} stopColor="#d8d8da" stopOpacity="0" />
            <stop offset={o(300)} stopColor="#d8d8da" stopOpacity="0.035" />
            <stop offset={o(430)} stopColor="#e2e2e4" stopOpacity="0.06" />
            <stop offset={o(560)} stopColor="#e2e2e4" stopOpacity="0.075" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('raysDiffuse')} fill="url(#ray-diffuse)" filter="url(#blur-rays)" />
      </svg>

      <svg className={styles.layer}>
        <defs>
          <linearGradient id="block-fill" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(200)} stopColor="#000" stopOpacity="0" />
            <stop offset={o(320)} stopColor="#000" stopOpacity="0.16" />
            <stop offset={o(560)} stopColor="#000" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient id="kerb-fade" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(218)} stopColor="#fff" stopOpacity="0" />
            <stop offset={o(250)} stopColor="#fff" stopOpacity="0.012" />
            <stop offset={o(285)} stopColor="#fff" stopOpacity="0.04" />
            <stop offset={o(385)} stopColor="#fff" stopOpacity="0.092" />
            <stop offset={o(491)} stopColor="#fff" stopOpacity="0.14" />
            <stop offset={o(560)} stopColor="#fff" stopOpacity="0.15" />
          </linearGradient>
          <linearGradient id="building-fade" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={g}>
            <stop offset={o(218)} stopColor="#e6e6e8" stopOpacity="0" />
            <stop offset={o(285)} stopColor="#e6e6e8" stopOpacity="0.032" />
            <stop offset={o(385)} stopColor="#e6e6e8" stopOpacity="0.075" />
            <stop offset={o(491)} stopColor="#e6e6e8" stopOpacity="0.115" />
            <stop offset={o(560)} stopColor="#e6e6e8" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('blockFill')} fill="url(#block-fill)" />
        <path ref={engine.bind('buildingLines')} fill="url(#building-fade)" />
        <path ref={engine.bind('kerbs')} fill="url(#kerb-fade)" />
      </svg>
      <GlowingRoute />
    </div>
  )
}
