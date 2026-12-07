import { GEOMETRY as G } from '../config/navigation'

/** Gradient stop offset for a screen depth d (gradients span dFar → dNear). */
export const depthOffset = (d: number) => ((d - G.dFar) / (G.dNear - G.dFar)).toFixed(4)
