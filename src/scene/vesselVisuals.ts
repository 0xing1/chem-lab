import { HOT_TUBE, JOINT } from '../app/store/heatingRig';
import { CatmullRomCurve3, CurvePath, CubicBezierCurve3, LineCurve3, Euler, Vector3 } from 'three';
import { apparatusModelRegistry, type ApparatusModelId } from '../assets/modelRegistry';
import { FREE_RIG, type ApparatusInstance } from '../app/store/labStore';

type VesselKind = 'beaker' | 'test-tube' | 'flask';

export const vesselModels = {
  beaker: 'beaker', 'test-tube': 'test-tube', flask: 'erlenmeyer-flask',
} as const satisfies Record<VesselKind, ApparatusModelId>;

export const isVessel = (kind: ApparatusInstance['kind']): kind is VesselKind => kind in vesselModels;

export function vesselProfile(kind: ApparatusInstance['kind']) {
  const model = isVessel(kind) ? vesselModels[kind] : 'beaker';
  const mouth = apparatusModelRegistry[model].targetHeight;
  if (kind === 'flask') return { mouth, bottom: 0.09, radius: 0.296, taper: 0.33, maxFill: 0.58 };
  if (kind === 'test-tube') return { mouth, bottom: 0.16, radius: 0.145, taper: 0, maxFill: 0.78 };
  return { mouth, bottom: 0.045, radius: 0.34, taper: 0, maxFill: 0.72 };
}

export function gasTubePath(tube: ApparatusInstance, items: Record<string, ApparatusInstance>) {
  const from = tube.fromVesselId ? items[tube.fromVesselId] : undefined;
  const to = tube.toVesselId ? items[tube.toVesselId] : undefined;
  if (!from && !to) {
    const [x, y, z] = tube.position;
    return new CatmullRomCurve3([new Vector3(x - 0.44, y, z), new Vector3(x, y + 0.16, z - 0.1), new Vector3(x + 0.44, y, z)]);
  }
  if (from?.kind === 'flask' && to?.kind === 'beaker') {
    const start = new Vector3(...from.position);
    start.y += vesselProfile(from.kind).mouth + JOINT.outlet;
    const stub = start.clone().add(new Vector3(0, 0.06, 0));
    const end = new Vector3(...to.position);
    end.z += FREE_RIG.dipZ;
    const profile = vesselProfile(to.kind);
    const upright = new Vector3(end.x, end.y + profile.mouth + 0.29, end.z);
    end.y += profile.bottom + 0.055;
    const seat = new Vector3(...items.stand.position);
    seat.y += FREE_RIG.saddleHeight;
    const shoulder = seat.y + 0.18;
    const path = new CurvePath<Vector3>();
    path.add(new LineCurve3(start, stub));
    // Both sides enter the open saddle with a horizontal tangent and a little slack.
    const tangent = upright.clone().sub(stub).setY(0).multiplyScalar(0.17);
    path.add(new CubicBezierCurve3(stub, new Vector3(stub.x, shoulder, stub.z), seat.clone().sub(tangent), seat));
    path.add(new CubicBezierCurve3(seat, seat.clone().add(tangent), new Vector3(end.x, shoulder, end.z), upright));
    path.add(new LineCurve3(upright, end));
    return path;
  }
  if (from?.kind === 'test-tube' && from.id === 'beakerA' && to) {
    const axis = new Vector3(0, 1, 0).applyEuler(new Euler(...from.rotation));
    const start = new Vector3(...from.position).addScaledVector(axis, HOT_TUBE.length + JOINT.outlet);
    const stub = start.clone().addScaledVector(axis, 0.06);
    const [x, y, z] = to.position;
    const profile = vesselProfile(to.kind);
    const top = y + profile.mouth + 0.43;
    const arch = new Vector3(x - 0.34, top, z);
    const bend = new Vector3(x, top - 0.28, z);
    const path = new CurvePath<Vector3>();
    path.add(new LineCurve3(start, stub));
    path.add(new CubicBezierCurve3(stub, stub.clone().addScaledVector(axis, 0.31),
      arch.clone().add(new Vector3(-0.38, 0, 0)), arch));
    path.add(new CubicBezierCurve3(arch, new Vector3(x - 0.14, top, z), new Vector3(x, top - 0.12, z), bend));
    path.add(new LineCurve3(bend, new Vector3(x, y + profile.bottom + 0.055, z)));
    return path;
  }
  const start = new Vector3(...(from?.position ?? tube.position));
  if (from) {
    const mouth = vesselProfile(from.kind).mouth;
    const outletTip = from.kind === 'test-tube' && from.id === 'beakerA' ? HOT_TUBE.length + JOINT.outlet : mouth - 0.12;
    start.add(new Vector3(0, outletTip, 0).applyEuler(new Euler(...from.rotation)));
  }
  if (!to) return new CatmullRomCurve3([start, start.clone().add(new Vector3(0, 0.4, -0.15)), new Vector3(...tube.position)]);
  const end = new Vector3(...to.position);
  const profile = vesselProfile(to.kind);
  const height = Math.max(start.y, end.y + profile.mouth) + 0.34;
  return new CatmullRomCurve3([
    start, new Vector3(start.x, height, start.z - 0.11),
    new Vector3((start.x + end.x) / 2, height + 0.12, (start.z + end.z) / 2 - 0.35),
    new Vector3(end.x, end.y + profile.mouth + 0.18, end.z - 0.05),
    new Vector3(end.x, end.y + profile.bottom + 0.055, end.z),
  ], false, 'centripetal');
}
