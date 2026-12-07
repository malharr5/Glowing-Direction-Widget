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
      <RoadVisualization />
      <NavigationHeader distanceIndex={text.distance} streetIndex={text.street} />
    </div>
  )
}
