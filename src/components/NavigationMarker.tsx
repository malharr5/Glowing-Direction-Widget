import { useEngine } from '../engine/EngineContext'
import { MARKER_PATH } from '../engine/geometry'
import styles from './NavigationMarker.module.css'

const VIEWBOX = '0 0 105 78'

/** Luminous rounded-triangle position marker with a warm, soft edge. */
export function NavigationMarker() {
  const engine = useEngine()
  return (
    <div className={styles.marker} ref={engine.bind('marker')}>
      <svg className={`${styles.shape} ${styles.haloWide}`} viewBox={VIEWBOX} ref={engine.bind('markerHalo')}>
        <filter id="blur-halo-wide" filterUnits="userSpaceOnUse" x="-60" y="-60" width="225" height="200">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <path d={MARKER_PATH} fill="#ff9d42" filter="url(#blur-halo-wide)" />
      </svg>
      <svg className={`${styles.shape} ${styles.haloTight}`} viewBox={VIEWBOX}>
        <filter id="blur-halo-tight" filterUnits="userSpaceOnUse" x="-30" y="-30" width="165" height="140">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <path d={MARKER_PATH} fill="#ffe0b0" filter="url(#blur-halo-tight)" />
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
