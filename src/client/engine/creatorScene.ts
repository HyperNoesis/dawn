import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Engine } from '@babylonjs/core/Engines/engine';
import { GizmoManager } from '@babylonjs/core/Gizmos/gizmoManager';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { PointerEventTypes } from '@babylonjs/core/Events/pointerEvents';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { CollisionPrimitive, CourseManifest } from '../../shared/courseManifest';

export type GizmoMode = 'move' | 'rotate' | 'scale' | 'select';

export interface CreatorSelectionInfo {
  id: string;
  kind: 'piece' | 'checkpoint' | 'finish' | 'hazard';
}

function hex(h: string, fallback = '#1EA8A8'): Color3 {
  try {
    return Color3.FromHexString(h);
  } catch {
    return Color3.FromHexString(fallback);
  }
}

function roleColor(role: CollisionPrimitive['role']): string {
  switch (role) {
    case 'safe': return '#2D6A4F';
    case 'shortcut': return '#C86D51';
    case 'boost': return '#1EA8A8';
    case 'wallrun': return '#1D3557';
    case 'decor_tree': return '#40916C';
    case 'decor_arch': return '#E07A5F';
    case 'road': return '#1E2A3A';
    case 'curb': return '#E9B44C';
    default: return '#D9CFC0';
  }
}

/**
 * Interactive Babylon.js 3D viewport for the Course Creator Studio.
 * Provides ArcRotate orbit/pan/zoom camera, Translate/Rotate/Scale gizmos,
 * grid snapping, selection highlighting, and instant live manifest sync.
 */
export class CreatorSceneController {
  private engine: Engine;
  private scene: Scene;
  private camera: ArcRotateCamera;
  private gizmo: GizmoManager;
  private pieceMeshes = new Map<string, Mesh>();
  private finishMesh: Mesh | null = null;
  private checkpointMeshes = new Map<string, Mesh>();
  private selectedId: string | null = null;
  private snapStep = 1;
  private disposed = false;

  onSelect?: (sel: CreatorSelectionInfo | null) => void;
  onPieceTransformed?: (
    id: string,
    kind: CreatorSelectionInfo['kind'],
    pos: { x: number; y: number; z: number },
    size: { x: number; y: number; z: number },
    rotationY: number
  ) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false });
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.84, 0.89, 0.92, 1);

    this.camera = new ArcRotateCamera('creatorCam', -Math.PI * 0.4, 1.02, 34, new Vector3(0, 2, 14), this.scene);
    this.camera.attachControl(canvas, true);
    this.camera.lowerRadiusLimit = 6;
    this.camera.upperRadiusLimit = 140;
    this.camera.wheelDeltaPercentage = 0.025;

    const hemi = new HemisphericLight('ch', new Vector3(0, 1, 0), this.scene);
    hemi.intensity = 0.88;
    const sun = new DirectionalLight('cs', new Vector3(-0.4, -0.8, -0.35), this.scene);
    sun.intensity = 1.05;

    // Reference architectural construction grid plane
    const gridFloor = MeshBuilder.CreateGround('editorGrid', { width: 120, height: 140, subdivisions: 24 }, this.scene);
    gridFloor.position.set(0, -1.2, 40);
    const gm = new StandardMaterial('gridMat', this.scene);
    gm.diffuseColor = hex('#CBD5E1');
    gm.wireframe = true;
    gm.alpha = 0.5;
    gridFloor.material = gm;
    gridFloor.isPickable = false;

    this.gizmo = new GizmoManager(this.scene);
    this.gizmo.usePointerToAttachGizmos = false;
    this.gizmo.positionGizmoEnabled = true;
    this.gizmo.rotationGizmoEnabled = false;
    this.gizmo.scaleGizmoEnabled = false;
    this.gizmo.clearGizmoOnEmptyPointerEvent = false;

    this.bindGizmoDragEnd();

    this.scene.onPointerObservable.add((pi) => {
      if (pi.type !== PointerEventTypes.POINTERDOWN) return;
      if (pi.event.button !== 0) return;
      const pick = this.scene.pick(this.scene.pointerX, this.scene.pointerY);
      if (pick?.hit && pick.pickedMesh?.metadata?.creatorId) {
        const meta = pick.pickedMesh.metadata as CreatorSelectionInfo;
        this.select(meta.id, meta.kind);
      }
    });

    this.engine.runRenderLoop(() => {
      if (!this.disposed) this.scene.render();
    });
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    if (!this.disposed) this.engine.resize();
  };

  private snap(val: number): number {
    if (this.snapStep <= 0) return Number(val.toFixed(2));
    return Number((Math.round(val / this.snapStep) * this.snapStep).toFixed(2));
  }

  private emitTransform(mesh: Mesh): void {
    const meta = mesh.metadata as CreatorSelectionInfo | undefined;
    if (!meta || !this.onPieceTransformed) return;
    const baseSize = (mesh.metadata as { baseSize?: { x: number; y: number; z: number } }).baseSize ?? { x: 1, y: 1, z: 1 };
    const sx = Math.max(0.5, Number((baseSize.x * Math.abs(mesh.scaling.x)).toFixed(2)));
    const sy = Math.max(0.4, Number((baseSize.y * Math.abs(mesh.scaling.y)).toFixed(2)));
    const sz = Math.max(0.5, Number((baseSize.z * Math.abs(mesh.scaling.z)).toFixed(2)));
    const px = this.snap(mesh.position.x);
    const py = this.snap(mesh.position.y);
    const pz = this.snap(mesh.position.z);
    mesh.position.set(px, py, pz);
    this.onPieceTransformed(meta.id, meta.kind, { x: px, y: py, z: pz }, { x: sx, y: sy, z: sz }, Number(mesh.rotation.y.toFixed(3)));
  }

  private bindGizmoDragEnd(): void {
    const attachEnd = (obs: { add: (cb: () => void) => void } | undefined) => {
      obs?.add(() => {
        if (this.gizmo.attachedMesh) {
          this.emitTransform(this.gizmo.attachedMesh as Mesh);
        }
      });
    };
    attachEnd(this.gizmo.gizmos.positionGizmo?.onDragEndObservable);
    attachEnd(this.gizmo.gizmos.rotationGizmo?.onDragEndObservable);
    attachEnd(this.gizmo.gizmos.scaleGizmo?.onDragEndObservable);
  }

  setGizmoMode(mode: GizmoMode): void {
    this.gizmo.positionGizmoEnabled = mode === 'move';
    this.gizmo.rotationGizmoEnabled = mode === 'rotate';
    this.gizmo.scaleGizmoEnabled = mode === 'scale';
    if (mode !== 'select' && this.gizmo.attachedMesh) {
      this.bindGizmoDragEnd();
    }
  }

  setSnapStep(step: number): void {
    this.snapStep = step;
    if (this.gizmo.gizmos.positionGizmo) {
      this.gizmo.gizmos.positionGizmo.snapDistance = step > 0 ? step : 0;
    }
    if (this.gizmo.gizmos.scaleGizmo) {
      this.gizmo.gizmos.scaleGizmo.snapDistance = step > 0 ? 0.25 : 0;
    }
  }

  select(id: string | null, kind: CreatorSelectionInfo['kind'] = 'piece'): void {
    this.selectedId = id;
    let targetMesh: Mesh | null = null;
    if (id) {
      if (kind === 'piece') targetMesh = this.pieceMeshes.get(id) ?? null;
      else if (kind === 'finish') targetMesh = this.finishMesh;
      else if (kind === 'checkpoint') targetMesh = this.checkpointMeshes.get(id) ?? null;
    }

    for (const m of this.pieceMeshes.values()) {
      const mat = m.material as StandardMaterial;
      mat.emissiveColor = m === targetMesh ? hex('#E9B44C').scale(0.38) : Color3.Black();
    }
    this.gizmo.attachToMesh(targetMesh);
    this.onSelect?.(id && targetMesh ? { id, kind } : null);
  }

  syncManifest(manifest: CourseManifest): void {
    for (const m of this.pieceMeshes.values()) m.dispose();
    this.pieceMeshes.clear();
    for (const m of this.checkpointMeshes.values()) m.dispose();
    this.checkpointMeshes.clear();
    if (this.finishMesh) {
      this.finishMesh.dispose();
      this.finishMesh = null;
    }

    // Pieces & decor
    for (const p of manifest.collision) {
      const mesh = MeshBuilder.CreateBox(
        `ed_${p.id}`,
        { width: p.size.x, height: p.size.y, depth: p.size.z },
        this.scene
      );
      mesh.position.set(p.position.x, p.position.y, p.position.z);
      if (p.rotationY) mesh.rotation.y = p.rotationY;
      const mat = new StandardMaterial(`edm_${p.id}`, this.scene);
      mat.diffuseColor = hex(roleColor(p.role));
      mat.alpha = p.kind === 'decor' ? 0.85 : 1;
      if (p.id === this.selectedId) {
        mat.emissiveColor = hex('#E9B44C').scale(0.38);
      }
      mesh.material = mat;
      mesh.metadata = { creatorId: p.id, id: p.id, kind: 'piece', baseSize: { ...p.size } };
      this.pieceMeshes.set(p.id, mesh);
    }

    // Checkpoints
    for (const cp of manifest.checkpoints) {
      const m = MeshBuilder.CreateBox(
        `edcp_${cp.id}`,
        { width: cp.trigger.size.x, height: cp.trigger.size.y, depth: 0.7 },
        this.scene
      );
      m.position.set(cp.trigger.position.x, cp.trigger.position.y, cp.trigger.position.z);
      const mat = new StandardMaterial(`edcpm_${cp.id}`, this.scene);
      mat.diffuseColor = hex('#1EA8A8');
      mat.alpha = 0.45;
      m.material = mat;
      m.metadata = { creatorId: cp.id, id: cp.id, kind: 'checkpoint', baseSize: { ...cp.trigger.size } };
      this.checkpointMeshes.set(cp.id, m);
    }

    // Finish gate
    if (manifest.finishTrigger) {
      const ft = manifest.finishTrigger;
      const m = MeshBuilder.CreateBox(
        'ed_finish',
        { width: ft.size.x, height: ft.size.y, depth: 1.2 },
        this.scene
      );
      m.position.set(ft.position.x, ft.position.y, ft.position.z);
      const mat = new StandardMaterial('ed_fin_m', this.scene);
      mat.diffuseColor = hex('#E9B44C');
      mat.alpha = 0.58;
      m.material = mat;
      m.metadata = { creatorId: 'finish', id: 'finish', kind: 'finish', baseSize: { ...ft.size } };
      this.finishMesh = m;
    }

    if (this.selectedId) {
      const found =
        this.pieceMeshes.get(this.selectedId) ??
        this.checkpointMeshes.get(this.selectedId) ??
        (this.selectedId === 'finish' ? this.finishMesh : null);
      this.gizmo.attachToMesh(found ?? null);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('resize', this.handleResize);
    this.gizmo.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
