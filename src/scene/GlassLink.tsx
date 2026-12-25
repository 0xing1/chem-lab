import { useMemo } from 'react';
import * as THREE from 'three';

type Sample = THREE.Vector3 | readonly number[];

// Reuse the route used by the flow animation. Wall thickness and the two
// annular end faces stay in scene units as the orbit camera moves.
export function GlassLink({ points }: { points: readonly Sample[] }) {
  const data = useMemo(() => {
    const path: THREE.Vector3[] = [];
    for (const p of points) {
      const v = p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(p[0],p[1],p[2]);
      if (!path.length || path[path.length - 1].distanceToSquared(v) > 1e-10) path.push(v);
    }
    if (path.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
    const axis = new THREE.Vector3(0,0,1);
    const rims = [0,1].map(t => ({ position:curve.getPoint(t), rotation:new THREE.Quaternion().setFromUnitVectors(axis,curve.getTangent(t)) }));
    return { curve, rims };
  }, [points]);
  if (!data) return null;
  return <group>
    <mesh renderOrder={2}>
      <tubeGeometry args={[data.curve, 80, .026, 16, false]} />
      <meshPhysicalMaterial color="#77b7c2" roughness={.14} clearcoat={.72} ior={1.47} transparent opacity={.52} depthWrite={false} />
    </mesh>
    <mesh renderOrder={1}>
      <tubeGeometry args={[data.curve, 80, .017, 16, false]} />
      <meshStandardMaterial color="#397484" transparent opacity={.40} depthWrite={false} side={THREE.BackSide} roughness={.21} />
    </mesh>
    {data.rims.map((rim,i) => <mesh key={i} position={rim.position} quaternion={rim.rotation} renderOrder={3}>
      <ringGeometry args={[.017, .026, 24]} />
      <meshStandardMaterial color="#97ced6" side={THREE.DoubleSide} roughness={.2} />
    </mesh>)}
  </group>;
}
