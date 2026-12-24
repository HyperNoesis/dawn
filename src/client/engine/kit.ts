import { AssetContainer, Color3, Mesh, MeshBuilder, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { CourseManifest } from '../../shared/courseManifest';
import '@babylonjs/loaders/glTF';

/** CC0 KayKit models (public/assets/kit): animated runners, coupes and world dressing. */
const cache = new WeakMap<Scene, Map<string, Promise<AssetContainer>>>();

function load(scene: Scene, name: string): Promise<AssetContainer> {
  let byName = cache.get(scene);
  if (!byName) cache.set(scene, (byName = new Map()));
  let pending = byName.get(name);
  if (!pending) {
    pending = LoadAssetContainerAsync(`/assets/kit/${name}.glb`, scene);
    pending.catch(() => byName!.delete(name));
    byName.set(name, pending);
  }
  return pending;
}

const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

export type RunnerState = 'Idle' | 'Walking_A' | 'Running_A' | 'Jump_Idle' | 'Dodge_Forward' | 'Cheer' | 'Lie_Idle';

export interface Model {
  node: TransformNode;
  meshes: Mesh[];
  play(state: RunnerState, speedRatio?: number): void;
  dispose(): void;
}

async function instantiate(scene: Scene, name: string, id: string, animated: boolean): Promise<Model> {
  const container = await load(scene, name);
  const entries = container.instantiateModelsToScene((n) => `${n}_${id}`, false, { doNotInstantiate: animated });
  const node = new TransformNode(`kit_${name}_${id}`, scene);
  entries.rootNodes.forEach((n) => (n.parent = node));
  const meshes = node.getChildMeshes(false) as Mesh[];
  meshes.forEach((m) => (m.isPickable = false));
  const groups: AnimationGroup[] = entries.animationGroups;
  groups.forEach((g) => g.stop());
  let current: AnimationGroup | undefined;
  return {
    node,
    meshes,
    play(state, speedRatio = 1) {
      const next = groups.find((g) => g.name.startsWith(state));
      if (!next) return;
      next.speedRatio = speedRatio;
      if (next === current) return;
      current?.stop();
      current = next;
      next.start(true, speedRatio);
    },
    dispose() {
      // Materials and textures belong to the shared container; only free this copy.
      groups.forEach((g) => g.dispose());
      entries.skeletons.forEach((s) => s.dispose());
      node.dispose(false, false);
    },
  };
}

const RUNNERS = ['rogue_hooded', 'knight', 'mage', 'rogue', 'barbarian'];
const CARS = ['car_sedan', 'car_hatchback', 'car_stationwagon', 'car_taxi'];

export async function createRunner(scene: Scene, playerId: string): Promise<Model> {
  const model = await instantiate(scene, RUNNERS[hash(playerId) % RUNNERS.length], playerId, true);
  model.node.scaling.setAll(0.82); // ~2.2u source height to the 1.85u collision capsule
  model.play('Idle');
  return model;
}

export async function createCoupe(scene: Scene, playerId: string): Promise<Model> {
  const model = await instantiate(scene, CARS[hash(playerId) % CARS.length], playerId, false);
  model.node.scaling.setAll(3.4); // 0.94u source length to a 3.2u racer
  return model;
}

type Prop = [name: string, weight: number, scale: number];
const CITY: Prop[] = 'abcdefgh'.split('').map((k) => [`building_${k}`, 1, 5] as Prop);
const WILDS: Prop[] = [['rock_a', 2, 9], ['rock_b', 2, 8], ['rocks_a', 2, 5], ['rocks_b', 2, 4.5], ['terrain_tall', 1, 6]];
const OUTPOST: Prop[] = [['basemodule_a', 1, 4], ['basemodule_d', 1, 4], ['structure_tall', 1, 5], ['windturbine_tall', 1, 6], ['rocks_b', 3, 4]];

/**
 * Non-colliding dressing placed strictly outside the playable bounds, so it can
 * never disagree with server collision. Returns a disposer.
 */
export function dressWorld(scene: Scene, manifest: CourseManifest): () => void {
  const root = new TransformNode('kit_dressing', scene);
  const made: Model[] = [];
  const owned: Array<{ dispose(): void }> = [];
  let alive = true;
  let seed = hash(manifest.mapId);
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  const { min, max } = manifest.bounds;
  const urban = manifest.theme === 'plaza_daylight' || manifest.theme.startsWith('circuit');
  const props = urban ? CITY : manifest.theme === 'unknown_sanctuary' ? OUTPOST : WILDS;
  const floor = urban ? -0.3 : manifest.killY + 1.2;

  const place = (name: string, scale: number, x: number, y: number, z: number, yaw: number) => {
    void instantiate(scene, name, `d${made.length}_${x.toFixed(0)}_${z.toFixed(0)}`, false)
      .then((model) => {
        if (!alive) return model.dispose();
        model.node.parent = root;
        model.node.position.set(x, y, z);
        model.node.rotation.y = yaw;
        model.node.scaling.setAll(scale);
        model.meshes.forEach((m) => m.freezeWorldMatrix());
        made.push(model);
      })
      .catch((error: unknown) => console.warn(`[District] dressing ${name} failed`, error));
  };

  if (urban) {
    const ground = MeshBuilder.CreateGround('kit_ground', { width: max.x - min.x + 90, height: max.z - min.z + 90 }, scene);
    ground.position.set((min.x + max.x) / 2, floor, (min.z + max.z) / 2);
    const mat = new StandardMaterial('kit_ground_mat', scene);
    mat.diffuseColor = Color3.FromHexString(manifest.theme === 'circuit_harbor' ? '#141c2e' : '#6f8f68');
    mat.specularColor = Color3.Black();
    ground.material = mat;
    ground.parent = root;
    ground.receiveShadows = true;
    ground.isPickable = false;
    owned.push(mat);
  }

  // Walk the perimeter just outside the bounds.
  const margin = 9, step = 13;
  const sides: Array<[Vector3, Vector3, number]> = [
    [new Vector3(min.x - margin, 0, min.z - margin), new Vector3(max.x + margin, 0, min.z - margin), 0],
    [new Vector3(max.x + margin, 0, min.z - margin), new Vector3(max.x + margin, 0, max.z + margin), -Math.PI / 2],
    [new Vector3(max.x + margin, 0, max.z + margin), new Vector3(min.x - margin, 0, max.z + margin), Math.PI],
    [new Vector3(min.x - margin, 0, max.z + margin), new Vector3(min.x - margin, 0, min.z - margin), Math.PI / 2],
  ];
  const total = props.reduce((sum, p) => sum + p[1], 0);
  for (const [from, to, yaw] of sides) {
    const count = Math.min(24, Math.floor(Vector3.Distance(from, to) / step));
    for (let i = 0; i < count; i++) {
      let roll = rand() * total;
      const [name, , scale] = props.find((p) => (roll -= p[1]) <= 0) ?? props[0];
      const at = Vector3.Lerp(from, to, (i + 0.5) / count);
      place(name, scale * (0.85 + rand() * 0.35), at.x, floor, at.z, urban ? yaw : rand() * Math.PI * 2);
      if (urban && i % 2 === 0) {
        const inward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).scale(6);
        place(i % 4 === 0 ? 'streetlight' : 'bush', i % 4 === 0 ? 4.5 : 3.5, at.x + inward.x, floor, at.z + inward.z, yaw);
      }
    }
  }

  return () => {
    alive = false;
    made.splice(0).forEach((m) => m.dispose());
    root.dispose(false, false);
    owned.forEach((o) => o.dispose());
  };
}
