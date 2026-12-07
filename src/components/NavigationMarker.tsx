import { useEngine } from '../engine/EngineContext'
import { MARKER_PATH } from '../engine/geometry'
import styles from './NavigationMarker.module.css'

const VIEWBOX = '0 0 105 78'

/** Luminous rounded-triangle position marker with a warm, soft edge. */
export function NavigationMarker() {
  const engine = useEngine()
  return (
    <div className={styles.marker} ref={engine.bind('marker')}>
      <svg className={`${styles.shape} ${styles.haloWide}`} viewBox={VIEWBOX}>
        <path d={MARKER_PATH} fill="#ff9d42" />
      </svg>
      <svg className={`${styles.shape} ${styles.haloTight}`} viewBox={VIEWBOX}>
        <path d={MARKER_PATH} fill="#ffe0b0" />
      </svg>
      <svg className={styles.shape} viewBox={VIEWBOX}>
        <defs>
          <linearGradient id="marker-body" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.55" stopColor="#fffaf5" />
            <stop offset="0.8" stopColor="#fcf1e6" />
            <stop offset="0.93" stopColor="#f6e2cf" />
            <stop offset="1" stopColor="#e6c6a6" />
          </linearGradient>
        </defs>
        <path d={MARKER_PATH} fill="url(#marker-body)" />
      </svg>
    </div>
  )
}
