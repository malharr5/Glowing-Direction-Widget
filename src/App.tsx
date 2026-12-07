import { useEffect, useState } from 'react'
import { DemoControls } from './components/DemoControls'
import { NavigationWidget } from './components/NavigationWidget'
import { EngineContext } from './engine/EngineContext'
import { NavEngine } from './engine/NavEngine'
import styles from './App.module.css'

export default function App() {
  const [engine] = useState(() => new NavEngine())
  const [playing, setPlaying] = useState(true)

  useEffect(() => engine.start(), [engine])
  useEffect(() => {
    // ?debug exposes the engine for automated visual checks.
    if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __nav: engine })
  }, [engine])
  useEffect(() => engine.onStatus((s) => setPlaying(s.playing)), [engine])

  // Keyboard testing: Space play/pause · R restart · A aspect · ←/→ step states.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return
      switch (e.key) {
        case ' ':
          e.preventDefault()
          engine.togglePlay()
          break
        case 'r':
        case 'R':
          engine.restart()
          break
        case 'a':
        case 'A':
          engine.setAspect(document.querySelector('[data-active="true"]')?.textContent === '1:1' ? 4 / 3 : 1)
          break
        case 'ArrowRight':
          engine.stepState(1)
          break
        case 'ArrowLeft':
          engine.stepState(-1)
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine])

  return (
    <EngineContext.Provider value={engine}>
      <main className={styles.page} data-paused={!playing}>
        <div className={styles.stage}>
          <NavigationWidget />
        </div>
        <DemoControls />
        <p className={styles.hint}>Space play/pause · R restart · A aspect · ← → step</p>
      </main>
    </EngineContext.Provider>
  )
}
