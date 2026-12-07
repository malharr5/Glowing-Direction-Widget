import { useEngine } from '../engine/EngineContext'
import { MARKER_FACET, MARKER_PATH } from '../engine/geometry'
import styles from './NavigationMarker.module.css'

const VIEWBOX = '0 0 105 86'

/** Luminous rounded-triangle position marker with a warm, soft edge. */
export function NavigationMarker() {
  const engine = useEngine()
  return (
    <div className={styles.marker} ref={engine.bind('marker')}>
      <svg className={`${styles.shape} ${styles.haloWide}`} viewBox={VIEWBOX} ref={engine.bind('markerHalo')}>
        <filter id="blur-halo-wide" filterUnits="userSpaceOnUse" x="-60" y="-60" width="225" height="210">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <path d={MARKER_PATH} fill="#ff9d42" filter="url(#blur-halo-wide)" />
      </svg>
      <svg className={`${styles.shape} ${styles.haloTight}`} viewBox={VIEWBOX}>
        <filter id="blur-halo-tight" filterUnits="userSpaceOnUse" x="-30" y="-30" width="165" height="150">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <path d={MARKER_PATH} fill="#ffe0b0" filter="url(#blur-halo-tight)" />
      </svg>
      <svg className={styles.shape} viewBox={VIEWBOX}>
        <defs>
          <linearGradient id="marker-body" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.55" stopColor="#fffaf5" />
            <stop offset="0.82" stopColor="#fcf0e4" />
            <stop offset="1" stopColor="#ecd2b8" />
          </linearGradient>
          <linearGradient id="marker-facet" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#e9cfb3" stopOpacity="0.04" />
            <stop offset="1" stopColor="#d3ad86" stopOpacity="0.26" />
          </linearGradient>
          <clipPath id="marker-clip">
            <path d={MARKER_PATH} />
          </clipPath>
        </defs>
        <path d={MARKER_PATH} fill="url(#marker-body)" />
        {/* Light from the upper left: the right side falls off a touch warmer, for volume. */}
        <path d={MARKER_FACET} fill="url(#marker-facet)" clipPath="url(#marker-clip)" />
      </svg>
    </div>
  )
}
