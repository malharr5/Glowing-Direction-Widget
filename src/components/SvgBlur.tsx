import { useEngine } from '../engine/EngineContext'

/**
 * SVG Gaussian blur whose radius is `units` reference units (scaled by the
 * engine on resize). Unlike a CSS `filter: blur()` on a composited layer, an
 * SVG filter is rasterised together with its content once, so moving or
 * fading the layer afterwards costs nothing per frame.
 */
export function SvgBlur({ id, units }: { id: string; units: number }) {
  const engine = useEngine()
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
      <feGaussianBlur ref={engine.bindBlur(units)} stdDeviation={units} />
    </filter>
  )
}
