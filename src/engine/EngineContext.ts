import { createContext, useContext } from 'react'
import type { NavEngine } from './NavEngine'

export const EngineContext = createContext<NavEngine | null>(null)

export function useEngine() {
  const engine = useContext(EngineContext)
  if (!engine) throw new Error('useEngine must be used inside <EngineContext.Provider>')
  return engine
}
