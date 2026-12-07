import { useEffect, useState } from 'react'
import { useEngine } from '../engine/EngineContext'
import type { EngineStatus } from '../engine/NavEngine'
import styles from './DemoControls.module.css'

/** Prototype controls — deliberately outside the widget. */
export function DemoControls() {
  const engine = useEngine()
  const [status, setStatus] = useState<EngineStatus | null>(null)
  useEffect(() => engine.onStatus(setStatus), [engine])
  if (!status) return null
  const square = status.aspectTarget < 1.15

  return (
    <div className={styles.controls}>
      <button className={styles.button} onClick={() => engine.togglePlay()} aria-label={status.playing ? 'Pause' : 'Play'}>
        {status.playing ? (
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <rect x="3.5" y="2.5" width="3" height="11" rx="1" />
            <rect x="9.5" y="2.5" width="3" height="11" rx="1" />
          </svg>
        ) : (
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4.5 3.1v9.8a.8.8 0 0 0 1.2.7l8-4.9a.8.8 0 0 0 0-1.4l-8-4.9a.8.8 0 0 0-1.2.7Z" />
          </svg>
        )}
      </button>
      <button className={styles.button} onClick={() => engine.restart()} aria-label="Restart demo">
        <svg viewBox="0 0 16 16" aria-hidden="true" className={styles.stroke}>
          <path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5" />
          <path d="M3.4 2.4v2.9h2.9" />
        </svg>
      </button>
      <div className={styles.segmented} role="radiogroup" aria-label="Aspect ratio">
        <span className={styles.thumb} data-right={!square} />
        <button role="radio" aria-checked={square} className={styles.segment} data-active={square} onClick={() => engine.setAspect(1)}>
          1:1
        </button>
        <button role="radio" aria-checked={!square} className={styles.segment} data-active={!square} onClick={() => engine.setAspect(4 / 3)}>
          4:3
        </button>
      </div>
    </div>
  )
}
