import { BlurText } from './BlurText'
import styles from './NavigationHeader.module.css'

export function DistanceDisplay({ value, unit }: { value: string; unit: string }) {
  return <BlurText line="distance" text={`${value} ${unit}`} className={styles.distance} />
}
