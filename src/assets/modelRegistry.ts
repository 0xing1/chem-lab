import studioSpiritLampUrl from './models/studio-spiritlamp.glb?url';
import studioTripodUrl from './models/studio-tripod.glb?url';
import studioRetortStandUrl from './models/studio-retortstand.glb?url';
import studioDropperUrl from './models/studio-dropper.glb?url';
import studioMicroSpoonUrl from './models/studio-microspoon.glb?url';
import studioDoseJarUrl from './models/studio-dosejar.glb?url';
import studioGlassRodUrl from './models/studio-glassrod.glb?url';
import studioThermometerUrl from './models/studio-thermometer.glb?url';
import studioReagentRackUrl from './models/studio-reagentrack.glb?url';
import studioConduitUrl from './models/studio-conduit.glb?url';
// Studio GLBs are exported one instrument per scene. The editable Blender files
// keep component names, while mounting and animations use the original snap points.
import { GAUZE_HEIGHT, HOT_TUBE, TABLE_Y, onTube, JOINT, WICK_X, WICK_Y } from '../app/store/heatingRig';
import beakerUrl from './models/precision-beaker.glb?url';
import erlenmeyerFlaskUrl from './models/precision-flask.glb?url';
import testTubeUrl from './models/precision-tube.glb?url';
import thermalStandUrl from './models/thermal-stand.glb?url';
import labToolsUrl from './models/lab-tools.glb?url';
import labBenchUrl from './models/workbench-precision.glb?url';
import rubberStopperUrl from './models/rubber-stopper.glb?url';
import storageStationUrl from './models/storage-station-refined-v4.glb?url';

export type ApparatusModelId =
  | 'beaker'
  | 'erlenmeyer-flask'
  | 'test-tube'
  | 'alcohol-lamp'
  | 'retort-stand'
  | 'thermal-stand'
  | 'tripod'
  | 'thermometer'
  | 'dropper'
  | 'reagent-rack'
  | 'glass-rod'
  | 'conduit'
  | 'spoon'
  | 'dose-jar'
  | 'lab-bench'
  | 'rubber-stopper'
  | 'storage-station';

export interface ModelSnapPoint {
  role: 'mouth' | 'base' | 'clamp' | 'flame' | 'tip';
  position: [number, number, number];
}

export interface ApparatusModelDefinition {
  id: ApparatusModelId;
  fileName: string;
  publicPath: string;
  bundledUrl: string;
  nodeName?: string;
  targetHeight: number;
  snapPoints: readonly ModelSnapPoint[];
  license: 'CC0-1.0' | 'legacy-local' | 'local-authored';
  sourceUrl: string;
  description: string;
}

const mintSource = 'https://mint.gg/free-3d-models/';
const labTools = {
  fileName: 'lab-tools.glb', publicPath: '/models/lab-tools.glb', bundledUrl: labToolsUrl,
  license: 'local-authored', sourceUrl: 'local:scripts/create-bench-tools.py',
} as const;

export const apparatusModelRegistry: Record<ApparatusModelId, ApparatusModelDefinition> = {
  'spoon': {
    id: 'spoon', fileName: 'studio-microspoon.glb', publicPath: '/models/studio-microspoon.glb', bundledUrl: studioMicroSpoonUrl,
    targetHeight: 0.15, snapPoints: [{ role: 'tip', position: [-0.328, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio MicroSpoon',
  },
  'dose-jar': {
    id: 'dose-jar', fileName: 'studio-dosejar.glb', publicPath: '/models/studio-dosejar.glb', bundledUrl: studioDoseJarUrl,
    targetHeight: 0.394, snapPoints: [{ role: 'mouth', position: [0, 0.394, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio DoseJar',
  },
  beaker: {
    id: 'beaker',
    fileName: 'precision-beaker.glb',
    publicPath: '/models/precision-beaker.glb',
    bundledUrl: beakerUrl,
    targetHeight: 1.02,
    snapPoints: [{ role: 'mouth', position: [0, 1.02, 0] }, { role: 'base', position: [0, 0, 0] }],
    license: 'local-authored',
    sourceUrl: 'local:scripts/create-precision-glassware.py',
    description: 'Borosilicate beaker with a pouring spout and fired graduations',
  },
  'erlenmeyer-flask': {
    id: 'erlenmeyer-flask',
    fileName: 'precision-flask.glb',
    publicPath: '/models/precision-flask.glb',
    bundledUrl: erlenmeyerFlaskUrl,
    targetHeight: 1.12,
    snapPoints: [{ role: 'mouth', position: [0, 1.12, 0] }, { role: 'base', position: [0, 0, 0] }],
    license: 'local-authored',
    sourceUrl: 'local:scripts/create-precision-flask.py',
    description: 'Open borosilicate flask with a rolled lip, return shoulder and fired scale',
  },
  'test-tube': {
    id: 'test-tube',
    fileName: 'precision-tube.glb',
    publicPath: '/models/precision-tube.glb',
    bundledUrl: testTubeUrl,
    targetHeight: 1.22,
    snapPoints: [{ role: 'mouth', position: [0, 1.22, 0] }, { role: 'base', position: [0, 0, 0] }],
    license: 'local-authored',
    sourceUrl: 'local:scripts/create-precision-glassware.py',
    description: 'Open borosilicate tube with a rolled rim and round bottom',
  },
  'alcohol-lamp': {
    id: 'alcohol-lamp', fileName: 'studio-spiritlamp.glb', publicPath: '/models/studio-spiritlamp.glb', bundledUrl: studioSpiritLampUrl,
    targetHeight: 0.54, snapPoints: [{ role: 'flame', position: [WICK_X, WICK_Y, 0] }, { role: 'base', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio SpiritLamp',
  },
  'retort-stand': {
    id: 'retort-stand', fileName: 'studio-retortstand.glb', publicPath: '/models/studio-retortstand.glb', bundledUrl: studioRetortStandUrl,
    targetHeight: 1.70, snapPoints: [{ role: 'clamp', position: [0.18, 1.18, 0] }, { role: 'base', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio RetortStand',
  },
  'thermal-stand': {
    id: 'thermal-stand', fileName: 'thermal-stand.glb', publicPath: '/models/thermal-stand.glb',
    bundledUrl: thermalStandUrl, targetHeight: 1.70,
    snapPoints: [
      { role: 'clamp', position: [0, onTube(HOT_TUBE.clamp)[1] - TABLE_Y, 0.29] },
      { role: 'base', position: [0, 0, 0] },
    ],
    license: 'local-authored', sourceUrl: 'local:scripts/create-thermal-stand.py',
    description: 'Three-finger stand with protective liners for the inclined generator tube',
  },
  'tripod': {
    id: 'tripod', fileName: 'studio-tripod.glb', publicPath: '/models/studio-tripod.glb', bundledUrl: studioTripodUrl,
    targetHeight: GAUZE_HEIGHT, snapPoints: [{ role: 'base', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio Tripod',
  },
  'thermometer': {
    id: 'thermometer', fileName: 'studio-thermometer.glb', publicPath: '/models/studio-thermometer.glb', bundledUrl: studioThermometerUrl,
    targetHeight: 0.82, snapPoints: [{ role: 'tip', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio Thermometer',
  },
  'dropper': {
    id: 'dropper', fileName: 'studio-dropper.glb', publicPath: '/models/studio-dropper.glb', bundledUrl: studioDropperUrl,
    targetHeight: 0.72, snapPoints: [{ role: 'tip', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio Dropper',
  },
  'reagent-rack': {
    id: 'reagent-rack', fileName: 'studio-reagentrack.glb', publicPath: '/models/studio-reagentrack.glb', bundledUrl: studioReagentRackUrl,
    targetHeight: 0.42, snapPoints: [{ role: 'base', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio ReagentRack',
  },
  'glass-rod': {
    id: 'glass-rod', fileName: 'studio-glassrod.glb', publicPath: '/models/studio-glassrod.glb', bundledUrl: studioGlassRodUrl,
    targetHeight: 1.32, snapPoints: [{ role: 'tip', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio GlassRod',
  },
  'conduit': {
    id: 'conduit', fileName: 'studio-conduit.glb', publicPath: '/models/studio-conduit.glb', bundledUrl: studioConduitUrl,
    targetHeight: 0.25, snapPoints: [{ role: 'base', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-instruments.py',
    description: 'Blender studio Conduit',
  },
  'lab-bench': {
    id: 'lab-bench',
    fileName: 'workbench-precision.glb',
    publicPath: '/models/workbench-precision.glb',
    bundledUrl: labBenchUrl,
    targetHeight: 1.09,
    snapPoints: [{ role: 'base', position: [0, 0, 0] }],
    license: 'local-authored',
    sourceUrl: 'local:scripts/create-precision-bench.py',
    description: 'Three-bay enamel cabinet, satin pulls and continuous graphite worktop',
  },
  'rubber-stopper': {
    id: 'rubber-stopper', fileName: 'rubber-stopper.glb', publicPath: '/models/rubber-stopper.glb', bundledUrl: rubberStopperUrl,
    targetHeight: JOINT.outlet - JOINT.inlet, snapPoints: [
      { role: 'mouth', position: [0, -JOINT.inlet, 0] }, { role: 'tip', position: [0, JOINT.outlet - JOINT.inlet, 0] },
    ],
    license: 'local-authored', sourceUrl: 'local:scripts/create-rubber-stopper.mjs', description: 'Single-hole rubber stopper with glass outlet',
  },
  'storage-station': {
    id: 'storage-station', fileName: 'storage-station-refined-v4.glb',
    publicPath: '/models/storage-station-refined-v4.glb', bundledUrl: storageStationUrl,
    targetHeight: 0.8225, snapPoints: [{ role: 'base', position: [0, 0, 0] }],
    license: 'local-authored', sourceUrl: 'local:scripts/create-storage-station.py',
    description: 'Organized laboratory storage station with multi-tube and beaker racks, labeled reagent bays, and a rinse and drying area',
  },
};

export const getApparatusModel = (id: ApparatusModelId) => apparatusModelRegistry[id];
