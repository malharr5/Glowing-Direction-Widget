import { NAV_STATES } from '../config/navigation'
import { BlurText } from './BlurText'
import { DirectionIndicator } from './DirectionIndicator'
import { DistanceDisplay } from './DistanceDisplay'
import styles from './NavigationHeader.module.css'

export function NavigationHeader({ distanceIndex, streetIndex }: { distanceIndex: number; streetIndex: number }) {
  const d = NAV_STATES[distanceIndex]
  const s = NAV_STATES[streetIndex]
  return (
    <div className={styles.header}>
      <DirectionIndicator />
      <DistanceDisplay value={d.distance} unit={d.unit} />
      <BlurText line="street" text={s.street} className={styles.street} />
      <span className={styles.srOnly} aria-live="polite">
        {d.distance} {d.unit === 'm' ? 'meters' : d.unit}, {s.street}
      </span>
    </div>
  )
}
