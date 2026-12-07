import { useEffect, useState } from 'react'
import { useEngine } from '../engine/EngineContext'
import { NavigationHeader } from './NavigationHeader'
import { RoadVisualization } from './RoadVisualization'
import styles from './NavigationWidget.module.css'

export function NavigationWidget() {
  const engine = useEngine()
  const [text, setText] = useState(engine.text)
  useEffect(() => engine.onText(setText), [engine])

  return (
    <div className={styles.card} ref={engine.bind('card')} role="img" aria-label="Turn-by-turn navigation widget">
      <div className={styles.road} ref={engine.bind('road')}>
        <RoadVisualization />
      </div>
      <NavigationHeader distanceIndex={text.distance} streetIndex={text.street} directionIndex={text.direction} />
    </div>
  )
}
