import { AssetContainer } from '@babylonjs/core/assetContainer';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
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
    pending = LoadAssetContainerAsync(`/assets/${name.includes('/') ? name : `kit/${name}`}.glb`, scene);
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

type Sized = [name: string, height: number];
interface World { ground: string; rock: string; clouds: boolean; heroes: Sized[]; details: Sized[]; peaks: string[] }

const MEADOW: Sized[] = [['tree_single_A', 3.6], ['tree_single_B', 3.2], ['rock_single_A', 1], ['rock_single_C', 1.2]];
const AUTUMN: Sized[] = [['tree_pine_orange_large', 4.5], ['tree_pine_yellow_large', 4], ['rock_single_A', 1], ['rock_single_C', 1.2]];
const RUINS: Sized[] = [['column', 3.5], ['rubble_large', 1.1], ['torch_lit', 1.6], ['tree_single_A', 3], ['rock_single_C', 1]];
const PEAKS = ['mountain_A_grass_trees', 'mountain_B_grass', 'mountain_C'];
const GREEN: World = { ground: '#6f9a5a', rock: '#8a6a52', clouds: true, details: MEADOW, peaks: PEAKS,
  heroes: [['trees_A_large', 5], ['trees_B_medium', 4.5], ['hills_A_trees', 4], ['arch', 6]] };

const WORLDS: Partial<Record<CourseManifest['theme'], World>> = {
  plaza_daylight: GREEN,
  heights_first_light: GREEN,
  daily_skyway: { ...GREEN, ground: '#7fa68a', rock: '#6f7f91' },
  azure_spire: { ...GREEN, ground: '#8fb9a8', rock: '#5f7f9c', heroes: [['trees_A_large', 5], ['pillar', 7], ['arch', 6]] },
  terracotta_canopy: { ...GREEN, ground: '#b9824f', rock: '#8e4a35', details: AUTUMN,
    heroes: [['tree_pine_orange_large', 7], ['tree_pine_yellow_large', 6.5], ['arch', 6]] },
  circuit_solaris: GREEN,
  circuit_harbor: { ...GREEN, clouds: false, details: [['post_lantern', 3], ['rock_single_A', 1], ['tree_single_B', 3]] },
  unknown_sanctuary: { ground: '#2f5a47', rock: '#26343a', clouds: false, details: RUINS, peaks: ['mountain_C'],
    heroes: [['wall_archedwindow_open', 6], ['arch', 7], ['pillar', 6.5], ['shrine_candles', 4], ['banner_triple_blue', 5]] },
};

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

  // Scenic islands, ruins, forests and clouds (CC0 KayKit, public/assets/world).
  // Sized from each model's real bounds so packs with different units match.
  const fit = (name: string, height: number, x: number, y: number, z: number, yaw: number) => {
    void instantiate(scene, `world/${name}`, `w${made.length}_${x.toFixed(1)}_${y.toFixed(1)}_${z.toFixed(1)}`, false)
      .then((model) => {
        if (!alive) return model.dispose();
        const box = model.node.getHierarchyBoundingVectors(true);
        const scale = height / Math.max(0.001, box.max.y - box.min.y);
        model.node.parent = root;
        model.node.scaling.setAll(scale);
        model.node.rotation.y = yaw;
        model.node.position.set(x, y - box.min.y * scale, z);
        if (name.startsWith('cloud')) clouds.push(model.node);
        else model.meshes.forEach((m) => m.freezeWorldMatrix());
        made.push(model);
      })
      .catch((error: unknown) => console.warn(`[District] scenery ${name} failed`, error));
  };

  // Clouds drift slowly and wrap around, so the sky never looks frozen
  const clouds: TransformNode[] = [];
  const drift = scene.onBeforeRenderObservable.add(() => {
    const step = Math.min(0.05, scene.getEngine().getDeltaTime() / 1000) * 0.9;
    for (const cloud of clouds) {
      cloud.position.z += step;
      if (cloud.position.z > manifest.bounds.max.z + 70) cloud.position.z = manifest.bounds.min.z - 40;
    }
  });
  const look = WORLDS[manifest.theme] ?? WORLDS.heights_first_light!;
  const solid = manifest.collision.filter((p) => p.kind !== 'decor');
  const edge = (axis: 'x' | 'z', dir: 1 | -1) =>
    dir * Math.max(...solid.map((p) => dir * p.position[axis] + p.size[axis] / 2));
  const x0 = edge('x', -1), x1 = edge('x', 1), z0 = edge('z', -1), z1 = edge('z', 1);
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];

  if (look.clouds) {
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      fit(i % 3 ? 'cloud_small' : 'cloud_big', 3 + rand() * 4, (side > 0 ? x1 : x0) + side * (30 + rand() * 60),
        12 + rand() * 24, z0 - 30 + rand() * (z1 - z0 + 70), rand() * Math.PI * 2);
    }
  }

  if (!urban) {
    const paint = (name: string, color: string) => {
      const mat = new StandardMaterial(name, scene);
      mat.diffuseColor = Color3.FromHexString(color);
      mat.specularColor = Color3.Black();
      owned.push(mat);
      return mat;
    };
    const grass = paint('isle_top', look.ground);
    const rock = paint('isle_rock', look.rock);
    const count = Math.min(18, Math.max(10, Math.round((z1 - z0) / 9)));
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      const width = 7 + rand() * 8;
      const z = z0 + ((i + rand() * 0.6) / count) * (z1 - z0 + 14);
      const x = (side > 0 ? x1 : x0) + side * (width / 2 + 4 + rand() * 12);
      // Sit just below the nearest stretch of course so islands climb with it
      const near = solid.reduce((a, b) => (Math.abs(a.position.z - z) < Math.abs(b.position.z - z) ? a : b));
      const top = near.position.y - 1.5 - rand() * 4;
      const cap = MeshBuilder.CreateCylinder(`isle_cap_${i}`, { height: 0.7, diameter: width, tessellation: 9 }, scene);
      cap.position.set(x, top - 0.35, z);
      cap.material = grass;
      const base = MeshBuilder.CreateCylinder(`isle_base_${i}`, { height: width * 0.8, diameterTop: width * 0.96, diameterBottom: width * 0.12, tessellation: 9 }, scene);
      base.position.set(x, top - 0.7 - width * 0.4, z);
      base.material = rock;
      for (const mesh of [cap, base]) {
        mesh.parent = root;
        mesh.isPickable = false;
        mesh.convertToFlatShadedMesh();
        mesh.freezeWorldMatrix();
      }
      const [hero, height] = pick(look.heroes);
      fit(hero, height * (0.85 + rand() * 0.3), x, top, z, rand() * Math.PI * 2);
      for (let k = 0; k < 4; k++) {
        const angle = (k / 4) * Math.PI * 2 + rand();
        const [name, size] = pick(look.details);
        fit(name, size * (0.8 + rand() * 0.4), x + Math.cos(angle) * width * 0.34, top, z + Math.sin(angle) * width * 0.34, rand() * Math.PI * 2);
      }
    }
    // Far peaks frame the end of each course
    for (let i = 0; i < 5; i++) {
      fit(pick(look.peaks), 24 + rand() * 20, x0 - 40 + (i / 4) * (x1 - x0 + 80), floor - 2, z1 + 55 + rand() * 25, rand() * Math.PI * 2);
    }
  } else {
    // Parks between the street and the skyline
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1;
      const [name, size] = pick(look.details);
      fit(name, size * 1.5, (side > 0 ? x1 : x0) + side * (3 + rand() * 5), floor, z0 + rand() * (z1 - z0), rand() * Math.PI * 2);
    }
  }

  return () => {
    alive = false;
    scene.onBeforeRenderObservable.remove(drift);
    made.splice(0).forEach((m) => m.dispose());
    root.dispose(false, false);
    owned.forEach((o) => o.dispose());
  };
}
