import { useEngine } from '../engine/EngineContext'
import styles from './DirectionIndicator.module.css'

/**
 * Turn arrow. A single glyph whose bend angle is driven by a spring in the
 * engine, so right → straight → left is a continuous morph, never an icon swap.
 */
export function DirectionIndicator() {
  const engine = useEngine()
  return (
    <svg className={styles.arrow} viewBox="0 0 180 170" aria-hidden="true">
      <defs>
        <linearGradient id="arrow-fade" gradientUnits="userSpaceOnUse" ref={engine.bind('arrowGradient')}>
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.38" stopColor="#fff" stopOpacity="0.96" />
          <stop offset="0.52" stopColor="#fff" stopOpacity="0.66" />
          <stop offset="0.7" stopColor="#fff" stopOpacity="0.36" />
          <stop offset="0.86" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="arrow-mask" maskUnits="userSpaceOnUse" x="-40" y="-40" width="260" height="250">
          <rect x="-40" y="-40" width="260" height="250" fill="url(#arrow-fade)" />
        </mask>
        <filter id="arrow-glow" filterUnits="userSpaceOnUse" x="-40" y="-40" width="260" height="250">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="blur" />
          <feComponentTransfer in="blur" result="halo">
            <feFuncA type="linear" slope="0.55" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode in="halo" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g mask="url(#arrow-mask)">
        <g filter="url(#arrow-glow)">
          <path ref={engine.bind('arrowStem')} fill="none" stroke="#fff" strokeWidth="20" strokeLinejoin="round" />
          <path ref={engine.bind('arrowHead')} fill="#fff" />
        </g>
      </g>
    </svg>
  )
}
