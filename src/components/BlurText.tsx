import { useEffect, useRef, useState } from 'react'
import { useEngine } from '../engine/EngineContext'
import type { TextLine } from '../engine/NavEngine'
import styles from './BlurText.module.css'

interface Item {
  key: number
  text: string
  phase: 'idle' | 'in' | 'out'
}

/**
 * Text that changes through a soft blur: the old value blurs and fades in
 * place while the new one resolves from blurred to sharp on the same baseline.
 * Each value is positioned independently by the engine, so a leaving value
 * never shifts when the incoming one has a different width.
 */
export function BlurText({ text, line, className }: { text: string; line: TextLine; className?: string }) {
  const engine = useEngine()
  const nextKey = useRef(1)
  const [items, setItems] = useState<Item[]>([{ key: 0, text, phase: 'idle' }])
  const current = items[items.length - 1]

  useEffect(() => {
    if (current.text === text) return
    const key = nextKey.current++
    setItems((prev) => [
      ...prev.filter((i) => i.phase !== 'out').map((i) => ({ ...i, phase: 'out' as const })),
      { key, text, phase: 'in' },
    ])
  }, [text, current.text])

  const onEnd = (item: Item) => () =>
    setItems((prev) =>
      item.phase === 'out'
        ? prev.filter((i) => i.key !== item.key)
        : prev.map((i) => (i.key === item.key ? { ...i, phase: 'idle' } : i)),
    )

  return (
    <div className={`${styles.line} ${className ?? ''}`}>
      {items.map((item) => (
        <span key={item.key} className={styles.slot} ref={engine.bindText(line)} aria-hidden={item.phase === 'out'}>
          <span className={`${styles.value} ${styles[item.phase]}`} onAnimationEnd={onEnd(item)}>
            {item.text}
          </span>
        </span>
      ))}
    </div>
  )
}
