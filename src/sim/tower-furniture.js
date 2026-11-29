// FUR1 ranges share a model's centred bounds. Dimensions below are metres (x, y, z).
// A placement uses the tower frame even on the mirrored twin. It does not stamp cells:
// the storey program owns the occupied rectangle, wall or overhead fixture it replaces.
import { MAT, SHAPE, SUB, prim } from './emit.js';

const steel = [0.24, 0.27, 0.28], wood = [0.39, 0.23, 0.12];
const enamel = [0.13, 0.27, 0.26], leather = [0.32, 0.13, 0.075], ivory = [0.74, 0.72, 0.62];
const metal = tag => [tag, steel, SUB.METAL];
const timber = tag => [tag, wood, SUB.FURN_WOOD];
const lamp = tag => [tag, ivory, 0, MAT.EMISSIVE];
const pieces = {
  desk: [[1.94, .76, .92], metal('DESK')],
  tallRack: [[1.09, 2.14, .50], metal('RCK1')], narrowRack: [[.59, 2.14, .50], metal('RCK2')],
  wideRack: [[2.22, 2.18, .68], metal('RCK3')],
  pendant: [[.43, .95, .43], metal('CORD'), lamp('GLOW')], strip: [[1.2, .05, .06], metal('RAIL'), lamp('TUBE')],
  stool: [[.41, .45, .43], metal('STUL')],
  cart: [[1.92, 1.52, .95], ['CART', enamel, 0, MAT.ENAMEL], metal('BREW'), ['CUPS', ivory, 0, MAT.GLOSS]],
  sign: [[.34, .68, .38], ['SIGN', [.82, .52, .035], 0]],
  clock: [[.51, .51, .06], ['DIAL', ivory, 0], ['HAND', [.04, .045, .045], 0]],
  carton: [[.44, .39, .58], ['BOXX', [.44, .31, .17], 0]],
  armchair: [[.78, .97, .93], timber('LEGS'), ['ARMS', [.19, .32, .30], SUB.FABRIC]],
  lounge: [[.79, .91, .93], ['LNGE', leather, SUB.FURN_LEATHER]],
  sofa: [[1.81, .71, .82], ['SOFA', [.34, .14, .15], SUB.FABRIC]],
  longTable: [[.46, .33, .92], timber('TBL1')],
  inlayTable: [[.95, .30, .95], ['BASE', [.09, .09, .10], 0], timber('TBL2')],
  cabinet: [[1.94, .60, .48], timber('CBNT')],
  bookcase: [[1.62, 1.96, .39], timber('CASE'), ['BOOK', leather, SUB.FURN_LEATHER]],
};

export function furnish(T, name, u, v, bottom = 0, facing = 'in', glow = null) {
  if (!T.P.keepGeometry) return;
  const [[w, h, d], ...parts] = pieces[name], [x, z] = T.F.pt(u, v);
  const [du, dv] = facing === 'across' ? [1, 0] : facing === 'out' ? [0, -1] : [0, 1];
  const [fx, fz] = T.F.pt(u + du, v + dv), yaw = Math.atan2(fx - x, fz - z);
  for (const [tag, tint, sub, mat = MAT.PLAIN] of parts) {
    const lit = mat === MAT.EMISSIVE;
    prim(T.P, SHAPE[`FURN_${tag}`], x, T.y + bottom + h / 2, z, w, h, d, mat, lit ? glow : tint, lit ? 2.6 : 0, sub, 0, 0, 0, yaw);
  }
}
