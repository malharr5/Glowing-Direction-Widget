import { NAV_STATES } from '../config/navigation'
import { useEngine } from '../engine/EngineContext'
import { BlurText } from './BlurText'
import { DirectionIndicator } from './DirectionIndicator'
import { DistanceDisplay } from './DistanceDisplay'
import styles from './NavigationHeader.module.css'

/**
 * Instruction header: one translucent panel holding the arrow, the direction
 * label in its own small box, the distance (largest type) and the street.
 */
export function NavigationHeader({
  distanceIndex,
  streetIndex,
  directionIndex,
}: {
  distanceIndex: number
  streetIndex: number
  directionIndex: number
}) {
  const engine = useEngine()
  const d = NAV_STATES[distanceIndex]
  const s = NAV_STATES[streetIndex]
  const dir = NAV_STATES[directionIndex]
  return (
    <div className={styles.header}>
      <div className={styles.panel} />
      <div className={styles.arrow}>
        <DirectionIndicator />
      </div>
      <div className={styles.pill} ref={engine.bind('pill')} />
      <BlurText line="direction" text={dir.direction} className={styles.direction} />
      <DistanceDisplay value={d.distance} unit={d.unit} />
      <BlurText line="street" text={s.street} className={styles.street} />
      <span className={styles.srOnly} aria-live="polite">
        {dir.direction}, {d.distance} {d.unit === 'm' ? 'meters' : d.unit}, {s.street}
      </span>
    </div>
  )
}
