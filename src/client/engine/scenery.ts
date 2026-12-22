import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { CourseManifest } from '../../shared/courseManifest';

/** Non-colliding backdrop: sky dome, ridgelines and instanced landmarks per world. */
type Kind = 'tree' | 'mesa' | 'tower' | 'crystal';
interface Look { zenith: string; ridge: string; crown: string; trunk: string; kind: Kind; peak: number; glow?: string }

const LOOKS: Record<CourseManifest['theme'], Look> = {
  plaza_daylight: { zenith: '#4f8fd0', ridge: '#5f8a6b', crown: '#3f7d4e', trunk: '#6b4a32', kind: 'tree', peak: 30 },
  heights_first_light: { zenith: '#5d86b8', ridge: '#9a7f6a', crown: '#c58b5c', trunk: '#8a5f48', kind: 'mesa', peak: 40 },
  daily_skyway: { zenith: '#4a78a8', ridge: '#6d849a', crown: '#d5dde4', trunk: '#70879c', kind: 'mesa', peak: 44 },
  terracotta_canopy: { zenith: '#7a8fb5', ridge: '#a8654a', crown: '#d9824f', trunk: '#8e4a35', kind: 'mesa', peak: 36 },
  azure_spire: { zenith: '#2f6fc0', ridge: '#5b86a8', crown: '#bfe4f2', trunk: '#3f6f96', kind: 'mesa', peak: 52 },
  circuit_solaris: { zenith: '#5a97c9', ridge: '#b09468', crown: '#f2ead8', trunk: '#8b8f96', kind: 'tower', peak: 26, glow: '#ffb347' },
  circuit_harbor: { zenith: '#070d1f', ridge: '#16233f', crown: '#24344f', trunk: '#1b2942', kind: 'tower', peak: 22, glow: '#4fd8ff' },
  unknown_sanctuary: { zenith: '#05100f', ridge: '#173a32', crown: '#52e0b4', trunk: '#1f4a3e', kind: 'crystal', peak: 46, glow: '#3fe8b0' },
};

export function buildScenery(scene: Scene, root: TransformNode, manifest: CourseManifest): void {
  const look = LOOKS[manifest.theme] ?? LOOKS.heights_first_light;
  const hex = (h: string) => Color3.FromHexString(h);
  let seed = [...manifest.mapId].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const { min, max } = manifest.bounds;
  const cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2;
  // Keep everything outside the playable footprint, within the camera far plane.
  const inner = Math.min(230, Math.hypot(max.x - min.x, max.z - min.z) / 2 + 14);
  const floor = manifest.killY + 1.2;

  const finish = (mesh: Mesh, mat: StandardMaterial) => {
    mesh.material = mat; mesh.parent = root; mesh.isPickable = false; return mesh;
  };
  const material = (name: string, color: string, emissive = 0) => {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = hex(color); m.specularColor = Color3.Black();
    m.emissiveColor = hex(color).scale(emissive);
    return m;
  };

  // Gradient sky: horizon matches fog so the distance blends seamlessly.
  const sky = MeshBuilder.CreateSphere('sky_dome', { diameter: 850, segments: 24, sideOrientation: Mesh.BACKSIDE, updatable: true }, scene);
  const pos = sky.getVerticesData(VertexBuffer.PositionKind)!;
  const colors: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const t = Math.pow(Math.max(0, pos[i + 1] / 425), 0.6);
    const c = Color3.Lerp(scene.fogColor, hex(look.zenith), t);
    colors.push(c.r, c.g, c.b, 1);
  }
  sky.setVerticesData(VertexBuffer.ColorKind, colors);
  const skyMat = new StandardMaterial('sky_mat', scene);
  skyMat.disableLighting = true; skyMat.emissiveColor = Color3.White(); skyMat.fogEnabled = false;
  finish(sky, skyMat); sky.infiniteDistance = true; sky.applyFog = false;

  // Two layered ridgelines for depth.
  [{ r: inner + 75, h: look.peak }, { r: inner + 120, h: look.peak * 1.6 }].forEach((layer, li) => {
    const positions: number[] = [], indices: number[] = [], normals: number[] = [];
    const seg = 72, phase = rand() * 6;
    const heights = Array.from({ length: seg }, (_, i) =>
      layer.h * (0.45 + 0.3 * Math.abs(Math.sin((i / seg) * Math.PI * 10 + phase)) + 0.35 * rand()));
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, h = heights[i % seg];
      positions.push(cx + Math.cos(a) * layer.r, floor, cz + Math.sin(a) * layer.r);
      positions.push(cx + Math.cos(a) * (layer.r + 18), floor + h, cz + Math.sin(a) * (layer.r + 18));
      if (i < seg) { const k = i * 2; indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const ridge = new Mesh(`ridge_${li}`, scene);
    const data = new VertexData();
    data.positions = positions; data.indices = indices; data.normals = normals; data.applyToMesh(ridge);
    const mat = material(`ridge_mat_${li}`, look.ridge, 0.18 + li * 0.12);
    mat.backFaceCulling = false;
    finish(ridge, mat);
  });

  // Landmarks on small islets, drawn with thin instances (3 draw calls total).
  const trunk = finish(MeshBuilder.CreateCylinder('scn_trunk', { height: 1, diameterTop: look.kind === 'mesa' ? 0.75 : 0.45, diameterBottom: 1, tessellation: 8 }, scene), material('scn_trunk_mat', look.trunk, 0.08));
  const crown = finish(
    look.kind === 'tree' ? MeshBuilder.CreateCylinder('scn_crown', { height: 1, diameterTop: 0, diameterBottom: 1, tessellation: 9 }, scene)
      : look.kind === 'crystal' ? MeshBuilder.CreatePolyhedron('scn_crown', { type: 1, size: 0.5 }, scene)
      : MeshBuilder.CreateCylinder('scn_crown', { height: 1, diameter: 1, tessellation: look.kind === 'mesa' ? 8 : 6 }, scene),
    material('scn_crown_mat', look.crown, look.kind === 'crystal' ? 0.55 : 0.1));
  const isle = finish(MeshBuilder.CreateSphere('scn_isle', { diameter: 1, segments: 6 }, scene), material('scn_isle_mat', look.ridge, 0.1));
  const lamp = look.glow ? finish(MeshBuilder.CreateBox('scn_lamp', { size: 1 }, scene), material('scn_lamp_mat', look.glow, 0.9)) : null;

  const add = (mesh: Mesh, x: number, y: number, z: number, sx: number, sy: number, sz: number, yaw: number) =>
    mesh.thinInstanceAdd(Matrix.Compose(new Vector3(sx, sy, sz), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x, y, z)));

  const count = look.kind === 'tree' ? 150 : 56;
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2, r = inner + 6 + rand() * 62, yaw = rand() * Math.PI;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const base = floor; // water line
    if (look.kind === 'tree') {
      const s = 2.5 + rand() * 4;
      add(isle, x, base, z, s * 2.2, s * 0.6, s * 2.2, yaw);
      add(trunk, x, base + s * 0.6, z, s * 0.25, s * 0.9, s * 0.25, yaw);
      add(crown, x, base + s * 1.5, z, s, s * 1.4, s, yaw);
      add(crown, x, base + s * 2.2, z, s * 0.72, s * 1.1, s * 0.72, yaw);
    } else {
      const h = 7 + rand() * look.peak * 0.7, w = 2.5 + rand() * 5;
      add(isle, x, base, z, w * 2.4, 2.4, w * 2.4, yaw);
      add(trunk, x, base + h / 2, z, w, h, w, yaw);
      if (look.kind === 'crystal') add(crown, x, base + h + 3, z, w * 0.7, w * 1.8, w * 0.7, yaw);
      else add(crown, x, base + h + 0.4, z, w * 1.15, 0.8, w * 1.15, yaw);
      if (lamp) for (let k = 1; k <= 3; k++) add(lamp, x, base + (h * k) / 4, z, w * 0.86, 0.22, w * 0.86, yaw);
    }
  }
}
