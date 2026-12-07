import { useEngine } from '../engine/EngineContext'
import { depthOffset as o } from '../engine/depth'
import { GlowingRoute } from './GlowingRoute'
import styles from './RoadVisualization.module.css'

/**
 * Perspective road: lane markings projected from a ground plane.
 * Paths are written by the engine; this component only declares the layers.
 */
export function RoadVisualization() {
  const engine = useEngine()
  return (
    <div className={styles.road} aria-hidden="true">
      <svg className={styles.layer}>
        <defs>
          <linearGradient id="lane-fade" gradientUnits="userSpaceOnUse" x1="0" x2="0" ref={engine.bindGradient}>
            <stop offset={o(228)} stopColor="#fff" stopOpacity="0" />
            <stop offset={o(252)} stopColor="#fff" stopOpacity="0" />
            <stop offset={o(285)} stopColor="#fff" stopOpacity="0.036" />
            <stop offset={o(385)} stopColor="#fff" stopOpacity="0.088" />
            <stop offset={o(491)} stopColor="#fff" stopOpacity="0.138" />
            <stop offset={o(540)} stopColor="#fff" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        <path ref={engine.bind('lanes')} fill="url(#lane-fade)" />
      </svg>
      <GlowingRoute />
    </div>
  )
}
