// Side effects the deep imports do not pull in on their own
import '@babylonjs/core/Culling/ray';
import '@babylonjs/core/Animations/animatable';
import '@babylonjs/core/Meshes/instancedMesh';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import '@babylonjs/core/Materials/standardMaterial';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import '@babylonjs/loaders/glTF';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Engine } from '@babylonjs/core/Engines/engine';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { Matrix } from '@babylonjs/core/Maths/math.vector';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture';
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Ray } from '@babylonjs/core/Culling/ray.core';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { buildScenery } from './scenery';
import { DistrictFx, type BurstKind } from './fx';
import { createCoupe, createRunner, dressWorld, type Model } from './kit';
import {
  createInitialVehicleExtra,
  stepCircuitVehicle,
  type VehicleExtraState,
} from '../../shared/circuitPhysics';
import { EMOTE_LABELS, QUICK_MESSAGES } from '../../shared/cosmetics';
import {
  evaluateHazardState,
  getDynamicBox,
  type CollisionPrimitive,
  type CourseManifest,
} from '../../shared/courseManifest';
import {
  SIMULATION_CONFIG,
  createInitialMovementState,
  getFlowTier,
  stepMovement,
  type MovementEvent,
  type MovementState,
  type NormalizedInput,
  SANCTUARY_OPEN,
} from '../../shared/movementCore';
import { quantizeAxis, quantizeYaw, type WireInputFrame } from '../../shared/protocol';
import type {
  GhostReplay,
  GraphicsPreset,
  PlayerCosmetics,
  PlayerSnapshotState,
  RaceSnapshot,
  UnknownPuzzleState,
  UserSettings,
} from '../../shared/types';
import type { DistrictAudioBus } from '../audio/audioBus';

export interface ActivePortalHint {
  id: string;
  label: string;
  subtitle: string;
  mode: string;
}

export interface LiveHudMetrics {
  dashCooldownRatio: number; // 0 ready .. 1 cooling down
  dashReady: boolean;
  speed: number;
  grounded: boolean;
  activePortal: ActivePortalHint | null;
  checkpointOrder: number;
  checkpointTotal: number;
  hazardWarning: boolean;
  fps: number;
  elapsedRaceMs: number;
  flowScore: number;
  flowTier: number;
  sliding: boolean;
  wallRunning: -1 | 0 | 1;
  boostActive: boolean;
  lap: number;
  lapsTotal: number;
  driftCharge: number;
  isCircuit: boolean;
  isCoop: boolean;
  coopSwitchesActive: number;
  coopSwitchesTotal: number;
  coopRelicsCollected: number;
  coopRelicsTotal: number;
  sanctuaryUnlocked: boolean;
}

export interface PlazaLeaderboardRow {
  rank: number;
  displayName: string;
  valueLabel: string;
}

interface PendingInputEntry {
  seq: number;
  tick: number;
  input: NormalizedInput;
}

interface AvatarRig {
  model?: Model;
  root: TransformNode;
  bodyGroup: TransformNode;
  body: Mesh;
  head: Mesh;
  leftArm: Mesh;
  rightArm: Mesh;
  leftLeg: Mesh;
  rightLeg: Mesh;
  shadowDisc: Mesh;
  trailRing: Mesh;
  plateSprite: Mesh;
  plateTexture: DynamicTexture;
  currentPlateKey: string;
  isVehicle: boolean;
  vehicleGroup?: TransformNode;
  boostCone?: Mesh;
  driftRing?: Mesh;
  phase: number;
  targetPos: Vector3;
  targetYaw: number;
  targetDashing: boolean;
  targetGrounded: boolean;
  targetSliding: boolean;
  targetWallRun: -1 | 0 | 1;
  targetBoost: boolean;
  targetDriftCharge: number;
  targetFinished: boolean;
}

function hexToColor3(hex: string, fallback = '#1EA8A8'): Color3 {
  try {
    return Color3.FromHexString(hex);
  } catch {
    return Color3.FromHexString(fallback);
  }
}

export function checkWebGLSupport(): { supported: boolean; reason?: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl2 = canvas.getContext('webgl2');
    if (gl2) return { supported: true };
    const gl1 = canvas.getContext('webgl');
    if (gl1) return { supported: true };
    return { supported: false, reason: 'WebGL is unavailable in this browser or hardware profile.' };
  } catch {
    return { supported: false, reason: 'Unable to initialize graphics context.' };
  }
}

export class DistrictSceneController {
  private canvas: HTMLCanvasElement;
  private engine: Engine;
  private scene: Scene;
  private renderingPipeline: DefaultRenderingPipeline | null = null;
  private glowLayer: GlowLayer | null = null;
  private shadowGenerator: ShadowGenerator | null = null;
  private shadowMapSize = 0;
  private shadowCasterMeshes: Mesh[] = [];
  private sunLight: DirectionalLight | null = null;
  private audio: DistrictAudioBus;
  private settings: UserSettings;

  private manifest: CourseManifest | null = null;
  private currentMode = 'plaza';
  private localUserId: string | null = null;
  private localCosmetics: PlayerCosmetics | null = null;
  private localDisplayName = 'Runner';

  private levelRoot: TransformNode;
  private avatarRoot: TransformNode;
  private dynamicMeshes = new Map<string, Mesh>();
  private coopBridgeMeshes = new Map<string, { mesh: Mesh; mat: StandardMaterial; requiresSwitchId: string }>();
  private coopSwitchMeshes = new Map<string, { pad: Mesh; ring: Mesh; mat: StandardMaterial; baseY: number }>();
  private coopRelicMeshes = new Map<string, TransformNode>();
  private hazardMeshes = new Map<string, { bar: Mesh; mat: StandardMaterial; beacon: Mesh }>();
  private checkpointMeshes = new Map<string, { ribbon: Mesh; mat: StandardMaterial; flagL: Mesh; flagR: Mesh }>();
  private scrollingTextures: DynamicTexture[] = [];
  private portalRings: Array<{ ring: Mesh; outer: Mesh; speed: number }> = [];
  private plazaSculptRing: Mesh | null = null;
  private plazaOuterRing: Mesh | null = null;
  private plazaBoardTex: DynamicTexture | null = null;
  private plazaLeaderboardRows: PlazaLeaderboardRow[] = [];
  private cloudMeshes: TransformNode[] = [];
  private waterMesh: Mesh | null = null;
  private plazaRippleMeshes: Array<{ mesh: Mesh; phase: number }> = [];
  private avatars = new Map<string, AvatarRig>();
  private ghostRig: AvatarRig | null = null;
  private disposeDressing: (() => void) | null = null;
  private activeGhost: GhostReplay | null = null;

  // Camera state
  private cameraYaw = 0;
  private cameraPitch = 0.34;
  private cameraDist = 9.4;
  private fx?: DistrictFx;
  private cameraRoll = 0;
  private cameraPos = new Vector3(0, 5, -9);
  private cameraLookAt = new Vector3(0, 1.5, 0);

  // Input state
  private inputState = {
    moveX: 0,
    moveY: 0,
    jumpPressed: false,
    dashPressed: false,
    slidePressed: false,
  };
  private inputSeq = 0;
  private simTick = 0;
  private simAccum = 0;
  private animTime = 0;
  private lastServerTick = 0;
  private lastRaceStartTick: number | null = null;
  private lastPhase: RaceSnapshot['phase'] = 'WAITING';
  private localState: MovementState = createInitialMovementState({ x: 0, y: 1.5, z: 0 }, 0);
  private localVehicle: VehicleExtraState = createInitialVehicleExtra(0);
  private coopState: UnknownPuzzleState | null = null;
  private pendingInputs: PendingInputEntry[] = [];
  private visualErrorOffset = new Vector3(0, 0, 0);
  private lastCountdownSec = -1;
  private lastFlowTier = 0;

  // Callbacks
  private onSendInput?: (frame: WireInputFrame) => void;
  private onHudUpdate?: (metrics: LiveHudMetrics) => void;
  private onEventBanner?: (text: string, tone: 'info' | 'success' | 'warn') => void;
  private onContextLost?: (lost: boolean) => void;

  private disposed = false;
  private hudThrottleAccum = 0;
  private disposedTextures: Texture[] = [];
  private materialPool: StandardMaterial[] = [];

  constructor(options: {
    canvas: HTMLCanvasElement;
    audio: DistrictAudioBus;
    settings: UserSettings;
    onSendInput?: (frame: WireInputFrame) => void;
    onHudUpdate?: (metrics: LiveHudMetrics) => void;
    onEventBanner?: (text: string, tone: 'info' | 'success' | 'warn') => void;
    onContextLost?: (lost: boolean) => void;
  }) {
    this.canvas = options.canvas;
    this.audio = options.audio;
    this.settings = { ...options.settings };
    this.onSendInput = options.onSendInput;
    this.onHudUpdate = options.onHudUpdate;
    this.onEventBanner = options.onEventBanner;
    this.onContextLost = options.onContextLost;

    this.engine = new Engine(this.canvas, this.settings.graphicsPreset !== 'low', {
      preserveDrawingBuffer: false,
      stencil: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    });
    this.applyGraphicsPreset(this.settings.graphicsPreset);

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.82, 0.89, 0.94, 1);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.0042;
    this.scene.fogColor = new Color3(0.82, 0.89, 0.94);

    const activeCam = new FreeCamera('chase_cam', new Vector3(0, 6, -10), this.scene);
    this.scene.activeCamera = activeCam;
    activeCam.minZ = 0.25;
    activeCam.maxZ = 480;
    if ('fov' in activeCam) {
      (activeCam as { fov: number }).fov = 0.92;
    }
    this.configureVisualPostProcessing();

    // Warm sunlit coastal three-point architectural lighting
    const hemi = new HemisphericLight('hemiFill', new Vector3(0, 1, 0), this.scene);
    hemi.intensity = 0.68;
    hemi.diffuse = new Color3(0.98, 0.96, 0.92);
    hemi.groundColor = new Color3(0.35, 0.42, 0.45);

    const sunKey = new DirectionalLight('sunKey', new Vector3(-0.42, -0.78, -0.45), this.scene);
    this.sunLight = sunKey;
    sunKey.position = new Vector3(40, 75, 35);
    sunKey.intensity = 1.45;
    sunKey.diffuse = new Color3(1.0, 0.94, 0.82);
    sunKey.specular = new Color3(0.45, 0.42, 0.36);
    this.configureShadowQuality();

    const seaRim = new DirectionalLight('seaRim', new Vector3(0.55, -0.25, 0.78), this.scene);
    seaRim.intensity = 0.42;
    seaRim.diffuse = new Color3(0.52, 0.82, 0.88);

    this.levelRoot = new TransformNode('levelRoot', this.scene);
    this.avatarRoot = new TransformNode('avatarRoot', this.scene);

    this.handleContextLost = this.handleContextLost.bind(this);
    this.handleContextRestored = this.handleContextRestored.bind(this);
    this.handleResize = this.handleResize.bind(this);

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    window.addEventListener('resize', this.handleResize);

    this.engine.runRenderLoop(() => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.update(dt);
      this.scene.render();
    });
  }

  private get isCircuit(): boolean {
    return this.currentMode === 'circuit_race' || this.currentMode === 'circuit_trial';
  }

  private get isCoop(): boolean {
    return this.currentMode === 'unknown_coop';
  }

  private handleContextLost(e: Event): void {
    e.preventDefault();
    this.onContextLost?.(true);
  }

  private handleContextRestored(): void {
    this.onContextLost?.(false);
  }

  private handleResize(): void {
    if (!this.disposed) {
      this.engine.resize();
    }
  }

  updateSettings(settings: UserSettings): void {
    const presetChanged = settings.graphicsPreset !== this.settings.graphicsPreset;
    this.settings = { ...settings };
    if (presetChanged) {
      this.applyGraphicsPreset(settings.graphicsPreset);
    }
  }

  private applyGraphicsPreset(preset: GraphicsPreset): void {
    const dpr = Math.min(window.devicePixelRatio || 1, preset === 'high' ? 2.0 : preset === 'balanced' ? 1.5 : 1.0);
    this.engine.setHardwareScalingLevel(1 / dpr);
    if (this.scene?.activeCamera) this.configureVisualPostProcessing();
    this.configureShadowQuality();
  }

  /** Create a small, quality-scaled directional shadow map for static world geometry. */
  private configureShadowQuality(): void {
    if (!this.sunLight) return;
    const preset = this.settings.graphicsPreset;
    if (preset === 'low') {
      this.shadowGenerator?.dispose();
      this.shadowGenerator = null;
      this.shadowMapSize = 0;
      return;
    }
    const targetSize = preset === 'high' ? 1024 : 512;
    if (!this.shadowGenerator || this.shadowMapSize !== targetSize) {
      this.shadowGenerator?.dispose();
      this.shadowGenerator = new ShadowGenerator(targetSize, this.sunLight);
      this.shadowMapSize = targetSize;
    } else {
      this.shadowGenerator.getShadowMap()?.renderList?.splice(0);
    }
    this.shadowGenerator.usePercentageCloserFiltering = true;
    this.shadowGenerator.filteringQuality = preset === 'high' ? ShadowGenerator.QUALITY_MEDIUM : ShadowGenerator.QUALITY_LOW;
    this.shadowGenerator.bias = 0.0007;
    this.shadowGenerator.normalBias = 0.025;
    for (const mesh of this.shadowCasterMeshes) {
      if (!mesh.isDisposed()) this.shadowGenerator.addShadowCaster(mesh);
    }
  }

  private registerWorldShadow(mesh: Mesh, receives = true): void {
    mesh.receiveShadows = receives;
    if (!this.shadowCasterMeshes.includes(mesh)) this.shadowCasterMeshes.push(mesh);
    this.shadowGenerator?.addShadowCaster(mesh);
  }

  /** A restrained cinematic pass; low devices stay on the lightweight native renderer. */
  private configureVisualPostProcessing(): void {
    if (!this.scene?.activeCamera) return;
    this.renderingPipeline?.dispose();
    this.renderingPipeline = null;

    // Low is a true lightweight fallback: native canvas antialiasing only.
    if (this.settings.graphicsPreset !== 'low') {
      this.renderingPipeline = new DefaultRenderingPipeline(
        'district_cinematic_pipeline',
        this.settings.graphicsPreset === 'high',
        this.scene,
        [this.scene.activeCamera]
      );
      if (!this.renderingPipeline.isSupported) {
        this.renderingPipeline.dispose();
        this.renderingPipeline = null;
      } else {
        const high = this.settings.graphicsPreset === 'high';
        this.renderingPipeline.fxaaEnabled = true;
        this.renderingPipeline.samples = high ? 4 : 2;
        this.renderingPipeline.imageProcessingEnabled = true;
        // Filmic response and a soft vignette: highlights roll off like a camera, not clip.
        this.renderingPipeline.imageProcessing.toneMappingEnabled = true;
        this.renderingPipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
        this.renderingPipeline.imageProcessing.vignetteEnabled = true;
        this.renderingPipeline.imageProcessing.vignetteWeight = 1.4;
        this.renderingPipeline.imageProcessing.contrast = high ? 1.12 : 1.07;
        this.renderingPipeline.imageProcessing.exposure = high ? 1.22 : 1.16;
        this.renderingPipeline.bloomEnabled = true;
        this.renderingPipeline.bloomThreshold = 0.86;
        this.renderingPipeline.bloomWeight = high ? 0.08 : 0.05;
        this.renderingPipeline.bloomKernel = high ? 56 : 28;
        this.renderingPipeline.bloomScale = 0.5;
        this.renderingPipeline.sharpenEnabled = false;
        if (high) {
          this.renderingPipeline.sharpen.edgeAmount = 0.18;
          this.renderingPipeline.sharpen.colorAmount = 0.72;
        }
      }
    }

    // Glow is reserved for the highest preset; balanced and low remain light.
    this.glowLayer?.dispose();
    this.glowLayer = null;
    if (this.settings.graphicsPreset === 'high') {
      this.glowLayer = new GlowLayer('district_emissive_glow', this.scene, { blurKernelSize: 24 });
      this.glowLayer.intensity = 0.18;
    }
  }

  setPlazaLeaderboard(rows: PlazaLeaderboardRow[]): void {
    this.plazaLeaderboardRows = rows.slice(0, 6);
    this.drawPlazaLeaderboard();
  }

  setLocalIdentity(userId: string, displayName: string, cosmetics: PlayerCosmetics): void {
    this.localUserId = userId;
    this.localDisplayName = displayName;
    this.localCosmetics = cosmetics;
    const existing = this.avatars.get(userId);
    if (existing) {
      this.disposeRig(existing);
      this.avatars.delete(userId);
      const rig = this.createAvatarRig(userId, displayName, cosmetics, false, this.isCircuit);
      this.avatars.set(userId, rig);
    }
  }

  setInput(input: {
    moveX: number;
    moveY: number;
    jumpPressed: boolean;
    dashPressed: boolean;
    slidePressed?: boolean;
  }): void {
    this.inputState = {
      moveX: input.moveX,
      moveY: input.moveY,
      jumpPressed: input.jumpPressed,
      dashPressed: input.dashPressed,
      slidePressed: Boolean(input.slidePressed),
    };
  }

  adjustCamera(deltaYaw: number, deltaPitch: number): void {
    const sens = this.settings.cameraSensitivity;
    this.cameraYaw += deltaYaw * sens;
    this.cameraPitch = Math.max(0.14, Math.min(1.02, this.cameraPitch + deltaPitch * sens));
  }

  setGhostReplay(ghost: GhostReplay | null): void {
    this.activeGhost = ghost;
    if (this.ghostRig) {
      this.disposeRig(this.ghostRig);
      this.ghostRig = null;
    }
    if (ghost && this.manifest && this.manifest.theme !== 'plaza_daylight') {
      this.ghostRig = this.createAvatarRig(
        `ghost_${ghost.runId}`,
        `Ghost · ${ghost.displayName}`,
        {
          accentColor: '#1EA8A8',
          visorStyle: 'amber_band',
          packStyle: 'compact_fin',
          trailStyle: 'subtle_spark',
          nameplateStyle: 'minimal_slate',
          vehiclePaint: '#1EA8A8',
        },
        true,
        this.isCircuit
      );
    }
  }

  loadManifest(manifest: CourseManifest, initialServerTick = 0, mode = 'plaza'): void {
    this.manifest = manifest;
    this.currentMode = mode;
    this.simTick = initialServerTick;
    this.lastServerTick = initialServerTick;
    this.lastRaceStartTick = null;
    this.lastCountdownSec = -1;
    this.lastFlowTier = 0;
    this.coopState = null;
    this.pendingInputs = [];
    this.visualErrorOffset.set(0, 0, 0);
    this.cameraYaw = manifest.spawnYaw;
    this.cameraPitch = this.isCircuit ? 0.28 : manifest.theme === 'plaza_daylight' ? 0.34 : 0.3;
    this.cameraDist = this.isCircuit ? 11.4 : manifest.theme === 'plaza_daylight' ? 10.6 : 8.9;
    this.cameraRoll = 0;

    const spawn = manifest.spawnPoints[0] ?? { x: 0, y: 1.5, z: 0 };
    this.localState = createInitialMovementState(spawn, manifest.spawnYaw);
    this.localVehicle = createInitialVehicleExtra(manifest.spawnYaw);

    this.clearLevel();
    // Rebuild avatar rigs when switching between runner & Circuit vehicle mode
    for (const rig of this.avatars.values()) {
      this.disposeRig(rig);
    }
    this.avatars.clear();

    this.applyDistrictAtmosphere(manifest.theme ?? 'heights_first_light');
    buildScenery(this.scene, this.levelRoot, manifest);
    this.disposeDressing = dressWorld(this.scene, manifest);

    // Reflecting coastal sea / mist basin beneath elevated architecture
    const waterY = manifest.killY + 1.4;
    const water = MeshBuilder.CreateGround('water_basin', { width: 420, height: 420 }, this.scene);
    water.position.set(0, waterY, manifest.theme === 'plaza_daylight' ? 0 : 70);
    const wColor =
      manifest.theme === 'unknown_sanctuary'
        ? '#1B4332'
        : manifest.theme === 'circuit_harbor'
        ? '#14213D'
        : manifest.theme === 'terracotta_canopy'
        ? '#2E6F6E'
        : '#1E6B7B';
    const wMat = this.makeMat('water_mat', wColor, wColor, 0.86);
    wMat.specularColor = new Color3(0.65, 0.78, 0.82);
    wMat.specularPower = 64;
    water.material = wMat;
    water.parent = this.levelRoot;
    water.receiveShadows = true;
    this.waterMesh = water;

    // Build course geometry + decorative architectural landmarks
    for (const prim of manifest.collision) {
      if (prim.kind === 'decor') {
        this.buildDecorMesh(prim);
        continue;
      }
      const mesh = this.buildCollisionMesh(prim);
      mesh.parent = this.levelRoot;
      mesh.metadata = { blocksCamera: true };
      this.registerWorldShadow(mesh, true);

      if (prim.role === 'bridge_coop' && prim.requiresSwitchId) {
        this.coopBridgeMeshes.set(prim.id, {
          mesh,
          mat: mesh.material as StandardMaterial,
          requiresSwitchId: prim.requiresSwitchId,
        });
      }

      if (prim.moving) {
        this.dynamicMeshes.set(prim.id, mesh);
        const rail = MeshBuilder.CreateBox(
          `rail_${prim.id}`,
          {
            width: prim.moving.axis === 'x' ? prim.moving.amplitude * 2 + 1 : 0.24,
            height: prim.moving.axis === 'y' ? prim.moving.amplitude * 2 + 0.5 : 0.24,
            depth: prim.moving.axis === 'z' ? prim.moving.amplitude * 2 + 1 : 0.24,
          },
          this.scene
        );
        rail.position.set(prim.position.x, prim.position.y, prim.position.z);
        rail.material = this.makeMat(`rail_mat_${prim.id}`, '#1EA8A8', '#1EA8A8', 0.48);
        rail.parent = this.levelRoot;
      }
    }

    // Checkpoints
    for (const cp of manifest.checkpoints) {
      this.buildCheckpointVisual(cp);
    }

    // Timing gate hazards
    for (const haz of manifest.hazards) {
      this.buildHazardVisual(haz);
    }

    // Co-op switches & collectible lantern relics (The Unknown)
    for (const sw of manifest.coopSwitches ?? []) {
      this.buildCoopSwitchVisual(sw);
    }
    for (const rel of manifest.coopRelics ?? []) {
      this.buildCoopRelicVisual(rel);
    }

    // Finish gate
    if (manifest.finishTrigger) {
      this.buildFinishGate(manifest.finishTrigger.position, manifest.finishTrigger.size.x);
    }

    // District landmarks, skyline & clouds
    if (manifest.theme === 'plaza_daylight') {
      this.buildPlazaDecor(manifest);
    } else {
      this.buildMetropolisSkyline(manifest.theme ?? 'heights_first_light');
      manifest.spawnPoints.forEach((sp, idx) => {
        const pad = MeshBuilder.CreateTorus(`sp_pad_${idx}`, { diameter: this.isCircuit ? 2.3 : 1.3, thickness: 0.09, tessellation: 28 }, this.scene);
        pad.position.set(sp.x, sp.y - 0.04, sp.z);
        pad.material = this.makeMat(`sp_mat_${idx}`, '#000000', '#E9B44C');
        pad.parent = this.levelRoot;
      });
    }

    // Clouds are painted into the sky dome.

    if (this.activeGhost) {
      this.setGhostReplay(this.activeGhost);
    }

    if (this.localUserId && this.localCosmetics) {
      const rig = this.createAvatarRig(
        this.localUserId,
        this.localDisplayName,
        this.localCosmetics,
        false,
        this.isCircuit
      );
      this.avatars.set(this.localUserId, rig);
    }
  }

  private applyDistrictAtmosphere(theme: string): void {
    switch (theme) {
      case 'plaza_daylight':
        this.scene.clearColor = new Color4(0.79, 0.88, 0.93, 1);
        this.scene.fogColor = new Color3(0.82, 0.89, 0.92);
        this.scene.fogDensity = 0.0038;
        break;
      case 'terracotta_canopy':
        this.scene.clearColor = new Color4(0.93, 0.81, 0.69, 1);
        this.scene.fogColor = new Color3(0.92, 0.80, 0.68);
        this.scene.fogDensity = 0.0044;
        break;
      case 'azure_spire':
        this.scene.clearColor = new Color4(0.68, 0.85, 0.93, 1);
        this.scene.fogColor = new Color3(0.71, 0.86, 0.93);
        this.scene.fogDensity = 0.0042;
        break;
      case 'circuit_solaris':
        this.scene.clearColor = new Color4(0.89, 0.86, 0.78, 1);
        this.scene.fogColor = new Color3(0.89, 0.86, 0.78);
        this.scene.fogDensity = 0.0034;
        break;
      case 'circuit_harbor':
        this.scene.clearColor = new Color4(0.14, 0.22, 0.34, 1);
        this.scene.fogColor = new Color3(0.15, 0.24, 0.36);
        this.scene.fogDensity = 0.004;
        break;
      case 'unknown_sanctuary':
        this.scene.clearColor = new Color4(0.17, 0.31, 0.27, 1);
        this.scene.fogColor = new Color3(0.18, 0.32, 0.28);
        this.scene.fogDensity = 0.0056;
        break;
      case 'daily_skyway':
        this.scene.clearColor = new Color4(0.75, 0.82, 0.87, 1);
        this.scene.fogColor = new Color3(0.75, 0.82, 0.87);
        this.scene.fogDensity = 0.0045;
        break;
      default:
        // heights_first_light — crisp golden coastal morning
        this.scene.clearColor = new Color4(0.87, 0.83, 0.75, 1);
        this.scene.fogColor = new Color3(0.87, 0.83, 0.75);
        this.scene.fogDensity = 0.0042;
        break;
    }
  }

  private clearLevel(): void {
    this.disposeDressing?.();
    this.disposeDressing = null;
    this.levelRoot.getChildren().forEach((c) => c.dispose(false, true));
    this.shadowCasterMeshes = [];
    this.plazaRippleMeshes = [];
    this.shadowGenerator?.getShadowMap()?.renderList?.splice(0);
    this.dynamicMeshes.clear();
    this.coopBridgeMeshes.clear();
    this.coopSwitchMeshes.clear();
    this.coopRelicMeshes.clear();
    this.hazardMeshes.clear();
    this.checkpointMeshes.clear();
    this.scrollingTextures = [];
    this.portalRings = [];
    this.cloudMeshes = [];
    this.plazaSculptRing = null;
    this.plazaOuterRing = null;
    this.plazaBoardTex = null;
    this.waterMesh = null;
    if (this.ghostRig) {
      this.disposeRig(this.ghostRig);
      this.ghostRig = null;
    }
    for (const tex of this.disposedTextures) {
      tex.dispose();
    }
    this.disposedTextures = [];
    for (const mat of this.materialPool) {
      mat.dispose();
    }
    this.materialPool = [];
  }

  private makeMat(name: string, diffuseHex: string, emissiveHex?: string, alpha = 1): StandardMaterial {
    const mat = new StandardMaterial(name, this.scene);
    mat.diffuseColor = hexToColor3(diffuseHex);
    // Broad, controlled highlights give stone, enamel and glass a more dimensional read.
    mat.specularColor = new Color3(0.34, 0.36, 0.39);
    mat.specularPower = 48;
    if (emissiveHex) {
      mat.emissiveColor = hexToColor3(emissiveHex).scale(0.32);
    }
    mat.alpha = alpha;
    this.materialPool.push(mat);
    return mat;
  }

  private makeArchitecturalTexture(
    name: string,
    bg: string,
    line: string,
    accentBorder?: string,
    pattern?: 'chevrons' | 'stripes' | 'wallrun' | 'road'
  ): DynamicTexture {
    const tex = new DynamicTexture(name, { width: 256, height: 256 }, this.scene, true);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 256);

    if (pattern === 'road') {
      ctx.fillStyle = '#E8DFD1';
      ctx.fillRect(122, 16, 12, 92);
      ctx.fillRect(122, 148, 12, 92);
      ctx.fillStyle = 'rgba(233, 180, 76, 0.55)';
      ctx.fillRect(6, 0, 6, 256);
      ctx.fillRect(244, 0, 6, 256);
    } else if (pattern === 'chevrons') {
      ctx.strokeStyle = '#E8DFD1';
      ctx.lineWidth = 18;
      for (let y = 20; y < 256; y += 64) {
        ctx.beginPath();
        ctx.moveTo(32, y + 36);
        ctx.lineTo(128, y);
        ctx.lineTo(224, y + 36);
        ctx.stroke();
      }
    } else if (pattern === 'wallrun') {
      ctx.fillStyle = 'rgba(232, 223, 209, 0.25)';
      for (let y = 20; y < 256; y += 44) {
        ctx.fillRect(0, y, 256, 10);
      }
      ctx.strokeStyle = '#E9B44C';
      ctx.lineWidth = 12;
      for (let x = 32; x < 256; x += 96) {
        ctx.beginPath();
        ctx.moveTo(x - 16, 92);
        ctx.lineTo(x + 28, 128);
        ctx.lineTo(x - 16, 164);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = line;
      ctx.lineWidth = 3;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, 256);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(256, i);
        ctx.stroke();
      }
      if (pattern === 'stripes') {
        ctx.fillStyle = 'rgba(233, 180, 76, 0.34)';
        for (let i = -256; i < 512; i += 48) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i + 20, 0);
          ctx.lineTo(i + 120, 256);
          ctx.lineTo(i + 100, 256);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // Deterministic mineral grain breaks the flat vector look without random churn.
    for (let i = 0; i < 150; i++) {
      const x = (i * 73 + 19) % 256;
      const y = (i * 109 + 31) % 256;
      const size = 1 + (i % 3);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(16,32,44,0.045)';
      ctx.fillRect(x, y, size, size);
    }

    if (accentBorder) {
      ctx.strokeStyle = accentBorder;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, 246, 246);
    }

    tex.wrapU = DynamicTexture.WRAP_ADDRESSMODE;
    tex.wrapV = DynamicTexture.WRAP_ADDRESSMODE;
    tex.anisotropicFilteringLevel = 8; // stops floor shimmer at grazing angles
    tex.update(true);
    this.disposedTextures.push(tex);
    return tex;
  }

  /** Repeating facade atlas with glass variation, mullions and restrained warm interiors. */
  private makeFacadeTexture(name: string, baseHex: string, glassHex: string, accentHex: string): DynamicTexture {
    const tex = new DynamicTexture(name, { width: 512, height: 512 }, this.scene, false);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    // Broad stone/composite panels keep the buildings from reading as flat coloured boxes.
    for (let y = 0; y < 512; y += 128) {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(0, y, 512, 5);
      ctx.fillStyle = 'rgba(12,25,38,0.11)';
      ctx.fillRect(0, y + 118, 512, 10);
    }
    for (let x = 0; x < 512; x += 128) {
      ctx.fillStyle = 'rgba(12,25,38,0.12)';
      ctx.fillRect(x, 0, 7, 512);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x + 7, 0, 3, 512);
    }

    const glass = ctx.createLinearGradient(0, 0, 512, 512);
    glass.addColorStop(0, glassHex);
    glass.addColorStop(0.48, '#263F52');
    glass.addColorStop(1, '#122738');

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 6; col++) {
        const x = 17 + col * 83;
        const y = 18 + row * 62;
        const warm = ((row * 7 + col * 11) % 9) === 0;
        ctx.fillStyle = 'rgba(7,19,30,0.48)';
        ctx.fillRect(x - 4, y - 4, 65, 48);
        ctx.fillStyle = warm ? 'rgba(239,190,120,0.88)' : glass;
        ctx.fillRect(x, y, 57, 39);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x + 3, y + 3, 3, 33);
        ctx.fillStyle = 'rgba(10,23,35,0.46)';
        ctx.fillRect(x + 27, y, 2, 39);
        ctx.fillRect(x, y + 37, 57, 3);
      }
    }

    // Thin architectural fins and a coloured datum line add a designed skyline rhythm.
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 9, 512);
    ctx.fillRect(503, 0, 9, 512);
    ctx.fillStyle = 'rgba(255,255,255,0.11)';
    ctx.fillRect(18, 0, 2, 512);
    ctx.fillRect(492, 0, 2, 512);

    tex.wrapU = DynamicTexture.WRAP_ADDRESSMODE;
    tex.wrapV = DynamicTexture.WRAP_ADDRESSMODE;
    tex.anisotropicFilteringLevel = 8; // stops floor shimmer at grazing angles
    tex.update(true);
    this.disposedTextures.push(tex);
    return tex;
  }

  private buildDecorMesh(prim: CollisionPrimitive): void {
    const group = new TransformNode(`dec_${prim.id}`, this.scene);
    group.position.set(prim.position.x, prim.position.y, prim.position.z);
    if (prim.rotationY) group.rotation.y = prim.rotationY;
    group.parent = this.levelRoot;

    if (prim.role === 'decor_tree') {
      const pot = MeshBuilder.CreateBox(`pot_${prim.id}`, { width: 2.2, height: 0.7, depth: 2.2 }, this.scene);
      pot.position.y = 0.35;
      pot.material = this.makeMat(`pot_m_${prim.id}`, '#E8DFD1');
      pot.parent = group;

      const trunk = MeshBuilder.CreateCylinder(
        `trk_${prim.id}`,
        { diameterTop: 0.28, diameterBottom: 0.48, height: prim.size.y * 0.55, tessellation: 8 },
        this.scene
      );
      trunk.position.y = prim.size.y * 0.28 + 0.5;
      trunk.material = this.makeMat(`trk_m_${prim.id}`, '#7B543D');
      trunk.parent = group;

      // Hundreds of individual leaves in one draw call per tone, instead of solid balls.
      let seed = 11 + prim.id.charCodeAt(prim.id.length - 1);
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      ['#2F5D3A', '#4A7C45', '#6E9A50'].forEach((hex, tone) => {
        const leaf = MeshBuilder.CreateDisc(`leaf_${prim.id}_${tone}`, { radius: 0.2, tessellation: 5 }, this.scene);
        const mat = this.makeMat(`leaf_m_${prim.id}_${tone}`, hex);
        mat.backFaceCulling = false;
        mat.twoSidedLighting = true;
        mat.specularColor = new Color3(0.05, 0.06, 0.03);
        mat.emissiveColor = hexToColor3(hex).scale(0.12);
        leaf.material = mat;
        leaf.parent = group;
        for (let i = 0; i < 260; i++) {
          const theta = rnd() * Math.PI * 2;
          const up = rnd() * 2 - 1;
          const r = Math.cbrt(rnd());
          const flat = Math.sqrt(1 - up * up) * r * prim.size.x * 0.72;
          const pos = new Vector3(
            Math.cos(theta) * flat,
            prim.size.y * 0.74 + up * r * prim.size.y * 0.24 + tone * 0.12,
            Math.sin(theta) * flat
          );
          const size = 0.7 + rnd() * 0.6;
          leaf.thinInstanceAdd(Matrix.Compose(
            new Vector3(size, size * 0.65, size),
            Quaternion.FromEulerAngles(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI),
            pos
          ));
        }
        this.registerWorldShadow(leaf, false);
      });
      return;
    }

    if (prim.role === 'decor_arch') {
      const span = Math.max(4, prim.size.x);
      const height = Math.max(4, prim.size.y);
      const depth = Math.max(0.9, prim.size.z);
      const archMat = this.makeMat(`ar_m_${prim.id}`, '#C86D51');
      const brassMat = this.makeMat(`ar_b_${prim.id}`, '#E9B44C', '#E9B44C');

      const colL = MeshBuilder.CreateBox(`arl_${prim.id}`, { width: 1.4, height, depth }, this.scene);
      colL.position.set(-span / 2 + 0.7, height / 2, 0);
      colL.material = archMat;
      colL.parent = group;

      const colR = colL.clone(`arr_${prim.id}`);
      colR.position.x = span / 2 - 0.7;
      colR.parent = group;

      const beam = MeshBuilder.CreateBox(`arb_${prim.id}`, { width: span + 0.8, height: 1.25, depth: depth + 0.3 }, this.scene);
      beam.position.set(0, height + 0.25, 0);
      beam.material = this.makeMat(`arbm_${prim.id}`, '#E8DFD1');
      beam.parent = group;

      const inlay = MeshBuilder.CreateBox(`ari_${prim.id}`, { width: span - 1.2, height: 0.28, depth: depth + 0.44 }, this.scene);
      inlay.position.set(0, height + 0.12, 0);
      inlay.material = brassMat;
      inlay.parent = group;
      return;
    }

    const fallback = MeshBuilder.CreateBox(
      `decb_${prim.id}`,
      { width: prim.size.x, height: prim.size.y, depth: prim.size.z },
      this.scene
    );
    fallback.material = this.makeMat(`decm_${prim.id}`, '#E8DFD1');
    fallback.parent = group;
  }

  private buildCollisionMesh(prim: CollisionPrimitive): Mesh {
    if (prim.kind === 'ramp' && prim.rampAxis) {
      const ramp = this.createWedgeMesh(prim.id, prim.size.x, prim.size.y, prim.size.z, prim.rampAxis);
      ramp.position.set(prim.position.x, prim.position.y, prim.position.z);
      ramp.material = this.getRoleMaterial(prim.role, prim.id);
      return ramp;
    }

    const box = MeshBuilder.CreateBox(
      prim.id,
      { width: prim.size.x, height: prim.size.y, depth: prim.size.z },
      this.scene
    );
    box.position.set(prim.position.x, prim.position.y, prim.position.z);
    if (prim.rotationY) box.rotation.y = prim.rotationY;
    box.material = this.getRoleMaterial(prim.role, prim.id);
    return box;
  }

  private createWedgeMesh(
    name: string,
    w: number,
    h: number,
    d: number,
    axis: '+z' | '-z' | '+x' | '-x'
  ): Mesh {
    const mesh = new Mesh(name, this.scene);
    const hw = w / 2;
    const hh = h / 2;
    const hd = d / 2;
    const positions = [
      -hw, -hh, -hd, hw, -hh, -hd, hw, -hh, hd, -hw, -hh, hd,
      -hw, -hh, -hd, -hw, hh, hd, hw, hh, hd, hw, -hh, -hd,
      -hw, -hh, hd, hw, -hh, hd, hw, hh, hd, -hw, hh, hd,
      -hw, -hh, -hd, -hw, -hh, hd, -hw, hh, hd,
      hw, -hh, -hd, hw, hh, hd, hw, -hh, hd,
    ];
    const indices = [
      0, 1, 2, 0, 2, 3,
      4, 6, 5, 4, 7, 6,
      8, 9, 10, 8, 10, 11,
      12, 13, 14,
      15, 16, 17,
    ];
    const normals: number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    const vd = new VertexData();
    vd.positions = positions;
    vd.indices = indices;
    vd.normals = normals;
    vd.applyToMesh(mesh);

    if (axis === '-z') mesh.rotation.y = Math.PI;
    else if (axis === '+x') mesh.rotation.y = Math.PI / 2;
    else if (axis === '-x') mesh.rotation.y = -Math.PI / 2;
    return mesh;
  }

  private getRoleMaterial(role: CollisionPrimitive['role'], id: string): StandardMaterial {
    const mat = new StandardMaterial(`mat_${id}`, this.scene);
    mat.specularColor = new Color3(0.22, 0.2, 0.18);
    mat.specularPower = 28;

    switch (role) {
      case 'plaza_stone': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#E8DFD1', '#CFC3B1');
        tex.uScale = 8;
        tex.vScale = 8;
        mat.diffuseTexture = tex;
        break;
      }
      case 'plaza_accent': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#C86D51', '#B35A3E', '#E9B44C');
        mat.diffuseTexture = tex;
        break;
      }
      case 'deck': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#D9CFC0', '#C2B49E', '#1D3557');
        mat.diffuseTexture = tex;
        break;
      }
      case 'safe': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#2D6A4F', '#40916C', '#E8DFD1');
        mat.diffuseTexture = tex;
        break;
      }
      case 'shortcut': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#C86D51', '#E07A5F', '#E9B44C', 'stripes');
        mat.diffuseTexture = tex;
        mat.emissiveColor = new Color3(0.14, 0.06, 0.02);
        break;
      }
      case 'trim': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#1D3557', '#1EA8A8', '#1EA8A8');
        mat.diffuseTexture = tex;
        mat.emissiveColor = new Color3(0.03, 0.12, 0.14);
        break;
      }
      case 'apron': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#EFEAE0', '#D4C8B6', '#E9B44C');
        mat.diffuseTexture = tex;
        break;
      }
      case 'wall': {
        mat.diffuseColor = hexToColor3('#B8ADA0');
        break;
      }
      case 'wallrun': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#1D3557', '#1EA8A8', '#E9B44C', 'wallrun');
        mat.diffuseTexture = tex;
        mat.emissiveColor = new Color3(0.04, 0.18, 0.2);
        this.scrollingTextures.push(tex);
        break;
      }
      case 'boost': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#1EA8A8', '#1EA8A8', '#E9B44C', 'chevrons');
        mat.diffuseTexture = tex;
        mat.emissiveColor = new Color3(0.1, 0.42, 0.42);
        this.scrollingTextures.push(tex);
        break;
      }
      case 'bridge_coop': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#2D6A4F', '#40916C', '#E9B44C');
        mat.diffuseTexture = tex;
        mat.emissiveColor = new Color3(0.06, 0.22, 0.16);
        mat.alpha = 0.22;
        mat.wireframe = true;
        break;
      }
      case 'road': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#1E2A3A', '#2B3B50', undefined, 'road');
        tex.uScale = 1;
        tex.vScale = 2;
        mat.diffuseTexture = tex;
        break;
      }
      case 'curb': {
        const tex = this.makeArchitecturalTexture(`tx_${id}`, '#E07A5F', '#E8DFD1', '#E8DFD1', 'stripes');
        mat.diffuseTexture = tex;
        break;
      }
    }
    this.materialPool.push(mat);
    return mat;
  }

  private buildCoopSwitchVisual(sw: NonNullable<CourseManifest['coopSwitches']>[number]): void {
    const mat = this.makeMat(`sw_mat_${sw.id}`, sw.colorHex, sw.colorHex, 0.92);
    const base = MeshBuilder.CreateCylinder(`sw_base_${sw.id}`, { diameter: sw.radius * 2, height: 0.28, tessellation: 24 }, this.scene);
    base.position.set(sw.position.x, sw.position.y + 0.12, sw.position.z);
    base.material = this.makeMat(`sw_bm_${sw.id}`, '#14213D');
    base.parent = this.levelRoot;

    const pad = MeshBuilder.CreateCylinder(`sw_pad_${sw.id}`, { diameter: sw.radius * 1.45, height: 0.26, tessellation: 20 }, this.scene);
    pad.position.set(sw.position.x, sw.position.y + 0.32, sw.position.z);
    pad.material = mat;
    pad.parent = this.levelRoot;

    const ring = MeshBuilder.CreateTorus(`sw_ring_${sw.id}`, { diameter: sw.radius * 1.85, thickness: 0.14, tessellation: 28 }, this.scene);
    ring.position.set(sw.position.x, sw.position.y + 0.45, sw.position.z);
    ring.material = this.makeMat(`sw_rm_${sw.id}`, '#E9B44C', '#E9B44C');
    ring.parent = this.levelRoot;

    this.coopSwitchMeshes.set(sw.id, { pad, ring, mat, baseY: sw.position.y + 0.32 });
  }

  private buildCoopRelicVisual(rel: NonNullable<CourseManifest['coopRelics']>[number]): void {
    const group = new TransformNode(`rel_${rel.id}`, this.scene);
    group.position.set(rel.position.x, rel.position.y, rel.position.z);
    group.parent = this.levelRoot;

    const core = MeshBuilder.CreatePolyhedron(`relc_${rel.id}`, { type: 1, size: 0.55 }, this.scene);
    core.material = this.makeMat(`relm_${rel.id}`, '#E9B44C', '#E9B44C');
    core.parent = group;

    const halo = MeshBuilder.CreateTorus(`relh_${rel.id}`, { diameter: 1.5, thickness: 0.08, tessellation: 24 }, this.scene);
    halo.rotation.x = Math.PI / 3;
    halo.material = this.makeMat(`relhm_${rel.id}`, '#1EA8A8', '#1EA8A8');
    halo.parent = group;

    this.coopRelicMeshes.set(rel.id, group);
  }

  private buildCheckpointVisual(cp: CourseManifest['checkpoints'][number]): void {
    const pos = cp.trigger.position;
    const width = cp.trigger.size.x;
    const baseY = cp.respawnPoint.y - 0.8;

    const pillarMat = this.makeMat(`cp_pillar_${cp.id}`, '#14213D');
    const left = MeshBuilder.CreateBox(`cp_l_${cp.id}`, { width: 0.65, height: 4.8, depth: 0.65 }, this.scene);
    left.position.set(pos.x - width / 2 + 0.4, baseY + 2.4, pos.z);
    left.material = pillarMat;
    left.parent = this.levelRoot;

    const right = left.clone(`cp_r_${cp.id}`);
    right.position.x = pos.x + width / 2 - 0.4;
    right.parent = this.levelRoot;

    const ribbonMat = this.makeMat(`cp_rib_mat_${cp.id}`, '#1EA8A8', '#1EA8A8', 0.34);
    const ribbon = MeshBuilder.CreateBox(
      `cp_rib_${cp.id}`,
      { width: width - 1.2, height: 0.4, depth: 0.28 },
      this.scene
    );
    ribbon.position.set(pos.x, baseY + 4.3, pos.z);
    ribbon.material = ribbonMat;
    ribbon.parent = this.levelRoot;

    const flagL = MeshBuilder.CreateCylinder(
      `cp_flag_l_${cp.id}`,
      { diameter: 0.72, height: 0.72, tessellation: 4 },
      this.scene
    );
    flagL.position.set(pos.x - width / 2 + 0.4, baseY + 5.2, pos.z);
    flagL.material = ribbonMat;
    flagL.parent = this.levelRoot;

    const flagR = flagL.clone(`cp_flag_r_${cp.id}`);
    flagR.position.x = pos.x + width / 2 - 0.4;
    flagR.parent = this.levelRoot;

    this.checkpointMeshes.set(cp.id, { ribbon, mat: ribbonMat, flagL, flagR });
  }

  private buildHazardVisual(haz: CourseManifest['hazards'][number]): void {
    const frameMat = this.makeMat(`hz_frame_${haz.id}`, '#14213D');
    const pillarL = MeshBuilder.CreateBox(`hz_pl_${haz.id}`, { width: 0.75, height: haz.size.y + 1.5, depth: 1.0 }, this.scene);
    pillarL.position.set(haz.position.x - haz.size.x / 2 - 0.35, haz.position.y + 0.4, haz.position.z);
    pillarL.material = frameMat;
    pillarL.parent = this.levelRoot;

    const pillarR = pillarL.clone(`hz_pr_${haz.id}`);
    pillarR.position.x = haz.position.x + haz.size.x / 2 + 0.35;
    pillarR.parent = this.levelRoot;

    const barMat = this.makeMat(`hz_bar_mat_${haz.id}`, '#E07A5F', '#C86D51', 0.92);
    const bar = MeshBuilder.CreateBox(
      `hz_bar_${haz.id}`,
      { width: haz.size.x, height: haz.size.y, depth: haz.size.z },
      this.scene
    );
    bar.position.set(haz.position.x, haz.position.y, haz.position.z);
    bar.material = barMat;
    bar.parent = this.levelRoot;

    const beacon = MeshBuilder.CreateBox(`hz_b_${haz.id}`, { width: haz.size.x + 1.4, height: 0.48, depth: 1.1 }, this.scene);
    beacon.position.set(haz.position.x, haz.position.y + haz.size.y / 2 + 1.05, haz.position.z);
    beacon.material = barMat;
    beacon.parent = this.levelRoot;

    this.hazardMeshes.set(haz.id, { bar, mat: barMat, beacon });
  }

  private buildFinishGate(pos: { x: number; y: number; z: number }, width: number): void {
    const baseY = pos.y - 2.2;
    const archMat = this.makeMat('finish_arch', '#E8DFD1', '#E9B44C');

    const pL = MeshBuilder.CreateBox('fin_l', { width: 1.2, height: 6.8, depth: 1.2 }, this.scene);
    pL.position.set(pos.x - width / 2, baseY + 3.4, pos.z);
    pL.material = archMat;
    pL.parent = this.levelRoot;

    const pR = pL.clone('fin_r');
    pR.position.x = pos.x + width / 2;
    pR.parent = this.levelRoot;

    const top = MeshBuilder.CreateBox('fin_top', { width: width + 2.4, height: 1.35, depth: 1.4 }, this.scene);
    top.position.set(pos.x, baseY + 6.9, pos.z);
    const tex = new DynamicTexture('fin_tex', { width: 512, height: 64 }, this.scene, false);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    for (let x = 0; x < 512; x += 32) {
      for (let y = 0; y < 64; y += 32) {
        ctx.fillStyle = ((x + y) / 32) % 2 === 0 ? '#14213D' : '#E8DFD1';
        ctx.fillRect(x, y, 32, 32);
      }
    }
    tex.update();
    this.disposedTextures.push(tex);
    const checkMat = new StandardMaterial('fin_check_mat', this.scene);
    checkMat.diffuseTexture = tex;
    checkMat.emissiveColor = new Color3(0.24, 0.22, 0.16);
    this.materialPool.push(checkMat);
    top.material = checkMat;
    top.parent = this.levelRoot;

    const line = MeshBuilder.CreateGround('fin_line', { width: width - 0.5, height: 2.0 }, this.scene);
    line.position.set(pos.x, baseY + 0.05, pos.z);
    line.material = checkMat;
    line.parent = this.levelRoot;
  }

  /** Load original, project-owned GLB art assets without blocking the first playable frame. */
  private loadDistrictAsset(fileName: string, position: Vector3, scale: number, yaw = 0): void {
    void SceneLoader.ImportMeshAsync('', '/assets/district/', fileName, this.scene)
      .then((result) => {
        if (this.disposed) {
          result.meshes.forEach((mesh) => mesh.dispose(false, true));
          return;
        }
        const root = new TransformNode(`asset_${fileName.replace(/[^a-z0-9]/gi, '_')}`, this.scene);
        root.position.copyFrom(position);
        root.rotation.y = yaw;
        root.scaling.setAll(scale);
        root.parent = this.levelRoot;
        for (const mesh of result.meshes) {
          mesh.parent = root;
          if (mesh instanceof Mesh) {
            mesh.isPickable = false;
            mesh.receiveShadows = true;
            this.registerWorldShadow(mesh, true);
          }
        }
      })
      .catch((error: unknown) => {
        // The procedural scene remains a complete fallback if an optional art asset fails.
        console.warn(`[District] Optional GLB asset failed to load: ${fileName}`, error);
      });
  }

  private glossTex: DynamicTexture | null = null;

  /** Sky-and-ground reflection that makes paint and glass read as polished surfaces. */
  private addGloss(mat: StandardMaterial, level: number): void {
    if (!this.glossTex) {
      // Owned by the scene, not the level, because player rigs outlive level reloads.
      const tex = new DynamicTexture('gloss_env', { width: 256, height: 128 }, this.scene, true);
      const ctx = tex.getContext() as CanvasRenderingContext2D;
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, '#3D78BD');
      g.addColorStop(0.48, '#EAF4FF');
      g.addColorStop(0.54, '#6F665A');
      g.addColorStop(1, '#2B2A28');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 128);
      tex.update();
      tex.coordinatesMode = Texture.FIXED_EQUIRECTANGULAR_MODE;
      this.glossTex = tex;
    }
    this.glossTex.level = 1;
    mat.reflectionTexture = this.glossTex;
    const fresnel = new FresnelParameters();
    fresnel.leftColor = new Color3(level * 2, level * 2, level * 2);
    fresnel.rightColor = new Color3(level * 0.4, level * 0.4, level * 0.4);
    fresnel.power = 2;
    mat.reflectionFresnelParameters = fresnel;
    mat.specularPower = 160;
  }

  /** Lawn beds with grass blades and flowers around each tree, for a lived-in garden feel. */
  private buildPlanting(spots: Array<{ x: number; z: number }>): void {
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const make = (name: string, hex: string, height: number, width: number) => {
      const mesh = MeshBuilder.CreateCylinder(name, { diameterTop: 0, diameterBottom: width, height, tessellation: 4 }, this.scene);
      const mat = this.makeMat(`${name}_m`, hex);
      mat.specularColor = new Color3(0.03, 0.03, 0.02);
      mat.emissiveColor = hexToColor3(hex).scale(0.1);
      mesh.material = mat;
      mesh.parent = this.levelRoot;
      return mesh;
    };
    const grass = make('plaza_grass', '#5C8A45', 0.34, 0.09);
    const flowers = ['#E8607A', '#F2C14E', '#F4F1FA'].map((hex, i) => make(`plaza_flower_${i}`, hex, 0.12, 0.18));
    const soil = this.makeMat('plaza_lawn', '#46703A');
    soil.specularColor = new Color3(0, 0, 0);
    spots.forEach(({ x, z }, index) => {
      const bed = MeshBuilder.CreateDisc(`plaza_bed_${index}`, { radius: 2.5, tessellation: 40 }, this.scene);
      bed.rotation.x = Math.PI / 2;
      bed.position.set(x, 0.025, z);
      bed.material = soil;
      bed.receiveShadows = true;
      bed.parent = this.levelRoot;
      for (let i = 0; i < 260; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 0.4 + Math.sqrt(rnd()) * 1.95;
        const isFlower = i % 9 === 0;
        const size = 0.7 + rnd() * 0.7;
        (isFlower ? flowers[i % 3] : grass).thinInstanceAdd(Matrix.Compose(
          new Vector3(size, size, size),
          Quaternion.FromEulerAngles((rnd() - 0.5) * 0.4, a, (rnd() - 0.5) * 0.4),
          new Vector3(x + Math.cos(a) * r, isFlower ? 0.28 : 0.17 * size, z + Math.sin(a) * r)
        ));
      }
    });
  }

  private buildPlazaDecor(manifest: CourseManifest): void {
    // Original authored GLB landmarks and foliage augment the procedural fallback scene.
    this.loadDistrictAsset('plaza_astrolabe.glb', new Vector3(-27, 0, -17), 0.82, Math.PI * 0.08);
    this.loadDistrictAsset('plaza_pavilion.glb', new Vector3(25, 0, -16), 0.82, Math.PI * 0.12);
    [
      [-26, 18], [26, 18], [-28, -4], [28, -4], [-8, 28], [8, 28],
    ].forEach(([x, z], index) => {
      this.loadDistrictAsset('garden_tree.glb', new Vector3(x, 0, z), 0.78 + (index % 3) * 0.08, index * 0.7);
    });
    // Central kinetic brass & navy astrolabe monument
    const plinth = MeshBuilder.CreateCylinder('plaza_plinth', { diameter: 4.8, height: 0.7, tessellation: 12 }, this.scene);
    plinth.position.set(0, 0.35, -1);
    plinth.material = this.makeMat('plinth_mat', '#E8DFD1');
    plinth.parent = this.levelRoot;

    const core = MeshBuilder.CreateCylinder(
      'plaza_obelisk',
      { diameterTop: 0.35, diameterBottom: 1.5, height: 7.4, tessellation: 6 },
      this.scene
    );
    core.position.set(0, 4.3, -1);
    core.material = this.makeMat('obelisk_mat', '#14213D', '#1EA8A8');
    core.parent = this.levelRoot;

    const ring = MeshBuilder.CreateTorus(
      'plaza_sculpt_ring',
      { diameter: 5.4, thickness: 0.24, tessellation: 48 },
      this.scene
    );
    ring.position.set(0, 4.8, -1);
    ring.rotation.x = 0.55;
    ring.material = this.makeMat('ring_bronze', '#E9B44C', '#E9B44C');
    ring.parent = this.levelRoot;
    this.plazaSculptRing = ring;

    const outerRing = MeshBuilder.CreateTorus(
      'plaza_outer_ring',
      { diameter: 6.8, thickness: 0.14, tessellation: 48 },
      this.scene
    );
    outerRing.position.set(0, 4.8, -1);
    outerRing.rotation.z = 0.85;
    outerRing.material = this.makeMat('ring_teal', '#1EA8A8', '#1EA8A8');
    outerRing.parent = this.levelRoot;
    this.plazaOuterRing = outerRing;

    // Reflecting central moat arc accents
    const pool = MeshBuilder.CreateCylinder('plaza_pool', { diameter: 10.5, height: 0.12, tessellation: 36 }, this.scene);
    pool.position.set(0, 0.06, -1);
    const water = this.makeMat('plaza_pool_mat', '#0E5C63', undefined, 0.94);
    water.specularColor = new Color3(0.9, 0.86, 0.74);
    water.specularPower = 180;
    pool.material = water;
    pool.parent = this.levelRoot;
    if (this.settings.graphicsPreset !== 'low') {
      // Live planar reflection: the monument, trees and sky appear in the water.
      const mirror = new MirrorTexture('plaza_mirror', this.settings.graphicsPreset === 'high' ? 1024 : 512, this.scene, true);
      mirror.mirrorPlane = new Plane(0, -1, 0, 0.12);
      mirror.renderListPredicate = (m) => m !== pool && !m.name.startsWith('plaza_ripple');
      mirror.refreshRate = this.settings.graphicsPreset === 'high' ? 1 : 2;
      mirror.level = 0.55;
      water.reflectionTexture = mirror;
      this.disposedTextures.push(mirror);
    }
    const rippleMat = this.makeMat('plaza_ripple_mat', '#8FD4CA', '#4CB8AE', 0.34);
    [7.1, 8.6, 9.8].forEach((diameter, idx) => {
      const ripple = MeshBuilder.CreateTorus(`plaza_ripple_${idx}`, { diameter, thickness: 0.035, tessellation: 64 }, this.scene);
      ripple.position.set(0, 0.145 + idx * 0.006, -1);
      ripple.rotation.x = Math.PI / 2;
      ripple.material = rippleMat;
      ripple.parent = this.levelRoot;
      this.plazaRippleMeshes.push({ mesh: ripple, phase: idx * 1.8 });
    });

    // Live Plaza Leaderboard Monolith showing real persisted server records
    this.buildPlazaLeaderboardMonolith();

    // Terracotta architectural gateway arches
    this.buildDecorMesh({
      id: 'plaza_arch_n',
      kind: 'decor',
      position: { x: 0, y: 0, z: 19 },
      size: { x: 14, y: 8.2, z: 1.8 },
      role: 'decor_arch',
    });

    // Multi-tier lush vertical garden planters
    const gardenCoords = [
      { x: -13, z: -13 },
      { x: 13, z: -13 },
      { x: -15, z: 14 },
      { x: 15, z: 14 },
      { x: -21, z: -6 },
      { x: 21, z: -6 },
      { x: -14, z: 5 },
      { x: 14, z: 5 },
    ];
    gardenCoords.forEach((c, i) => {
      this.buildDecorMesh({
        id: `plaza_tree_${i}`,
        kind: 'decor',
        position: { x: c.x, y: 0, z: c.z },
        size: { x: 2.8, y: 5.2 + (i % 2) * 1.1, z: 2.8 },
        role: 'decor_tree',
      });
    });

    this.buildPlanting(gardenCoords);

    // Human-scale street furniture gives the hub believable places to gather.
    const benchStone = this.makeMat('plaza_bench_stone', '#B9AA97');
    const benchWood = this.makeMat('plaza_bench_wood', '#815B45');
    const benchMetal = this.makeMat('plaza_bench_metal', '#223A4C');
    const lampMetal = this.makeMat('plaza_lamp_metal', '#223A4C');
    const lampGlow = this.makeMat('plaza_lamp_glow', '#FFE7B0', '#FFE7B0');
    const benchSpots = [
      { x: -19, z: 4, yaw: Math.PI / 2 }, { x: 19, z: 4, yaw: -Math.PI / 2 },
      { x: -8, z: -19, yaw: 0 }, { x: 8, z: -19, yaw: 0 },
    ];
    benchSpots.forEach((spot, idx) => {
      const root = new TransformNode(`plaza_bench_${idx}`, this.scene);
      root.position.set(spot.x, 0, spot.z);
      root.rotation.y = spot.yaw;
      root.parent = this.levelRoot;
      const seat = MeshBuilder.CreateBox(`bench_seat_${idx}`, { width: 3.2, height: 0.22, depth: 0.82 }, this.scene);
      seat.position.y = 0.62; seat.material = benchWood; seat.parent = root;
      const back = MeshBuilder.CreateBox(`bench_back_${idx}`, { width: 3.2, height: 0.82, depth: 0.16 }, this.scene);
      back.position.set(0, 1.08, -0.34); back.material = benchStone; back.parent = root;
      [-1.2, 1.2].forEach((x, support) => {
        const leg = MeshBuilder.CreateBox(`bench_leg_${idx}_${support}`, { width: 0.18, height: 0.62, depth: 0.62 }, this.scene);
        leg.position.set(x, 0.31, 0); leg.material = benchMetal; leg.parent = root;
      });
    });

    const lampPositions = [
      [-23, -15], [23, -15], [-24, 15], [24, 15], [-5, 25], [5, 25],
    ];
    lampPositions.forEach(([x, z], idx) => {
      const pole = MeshBuilder.CreateCylinder(`plaza_lamp_pole_${idx}`, { diameter: 0.16, height: 4.6, tessellation: 12 }, this.scene);
      pole.position.set(x, 2.3, z); pole.material = lampMetal; pole.parent = this.levelRoot;
      const cap = MeshBuilder.CreateSphere(`plaza_lamp_cap_${idx}`, { diameter: 0.56, segments: 12 }, this.scene);
      cap.position.set(x, 4.72, z); cap.scaling.set(1.0, 0.42, 1.0); cap.material = lampGlow; cap.parent = this.levelRoot;
      const collar = MeshBuilder.CreateTorus(`plaza_lamp_collar_${idx}`, { diameter: 0.42, thickness: 0.055, tessellation: 20 }, this.scene);
      collar.position.set(x, 4.38, z); collar.material = benchStone; collar.parent = this.levelRoot;
    });

    // Activity portals
    for (const portal of manifest.portals ?? []) {
      this.buildPortalVisual(portal);
    }

    this.buildMetropolisSkyline('plaza_daylight');
  }

  private buildPlazaLeaderboardMonolith(): void {
    const stand = MeshBuilder.CreateBox('lb_stand', { width: 5.6, height: 4.5, depth: 0.45 }, this.scene);
    stand.position.set(-7.5, 2.25, 9.5);
    stand.rotation.y = Math.PI * 0.22;
    stand.material = this.makeMat('lb_stand_m', '#14213D');
    stand.parent = this.levelRoot;

    const screen = MeshBuilder.CreatePlane('lb_screen', { width: 5.0, height: 3.8 }, this.scene);
    screen.position.set(-7.32, 2.4, 9.32);
    screen.rotation.y = Math.PI * 0.22;
    const tex = new DynamicTexture('lb_dyn_tex', { width: 512, height: 384 }, this.scene, false);
    this.disposedTextures.push(tex);
    this.plazaBoardTex = tex;
    const mat = new StandardMaterial('lb_scr_mat', this.scene);
    mat.diffuseTexture = tex;
    mat.emissiveTexture = tex;
    mat.disableLighting = true;
    this.materialPool.push(mat);
    screen.material = mat;
    screen.parent = this.levelRoot;
    this.drawPlazaLeaderboard();
  }

  private drawPlazaLeaderboard(): void {
    if (!this.plazaBoardTex) return;
    const ctx = this.plazaBoardTex.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#14213D';
    ctx.fillRect(0, 0, 512, 384);
    ctx.strokeStyle = '#E9B44C';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 368);

    ctx.fillStyle = '#E9B44C';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('DISTRICT LEADERS', 28, 52);

    ctx.fillStyle = '#1EA8A8';
    ctx.fillRect(28, 66, 456, 3);

    if (this.plazaLeaderboardRows.length === 0) {
      ctx.fillStyle = '#E8DFD1';
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No verified runs recorded yet.', 256, 190);
      ctx.fillStyle = '#9FB3C8';
      ctx.font = '18px sans-serif';
      ctx.fillText('Enter Rift Run or Practice to claim #1', 256, 228);
    } else {
      ctx.textAlign = 'left';
      this.plazaLeaderboardRows.forEach((row, idx) => {
        const y = 114 + idx * 42;
        ctx.fillStyle = idx === 0 ? '#E9B44C' : '#1EA8A8';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText(`#${row.rank}`, 32, y);
        ctx.fillStyle = '#F5F2EB';
        ctx.font = '22px sans-serif';
        ctx.fillText(row.displayName.slice(0, 16), 88, y);
        ctx.fillStyle = '#E9B44C';
        ctx.textAlign = 'right';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText(row.valueLabel, 476, y);
        ctx.textAlign = 'left';
      });
    }
    this.plazaBoardTex.update();
  }

  private buildPortalVisual(portal: NonNullable<CourseManifest['portals']>[number]): void {
    const pMat = this.makeMat(`p_mat_${portal.id}`, portal.colorHex, portal.colorHex, 0.94);
    const padMat = this.makeMat(`p_pad_${portal.id}`, '#14213D', portal.colorHex, 0.92);

    const floorPad = MeshBuilder.CreateCylinder(
      `p_floor_${portal.id}`,
      { diameter: portal.radius * 1.48, height: 0.2, tessellation: 32 },
      this.scene
    );
    floorPad.position.set(portal.position.x, portal.position.y + 0.1, portal.position.z);
    floorPad.material = padMat;
    floorPad.parent = this.levelRoot;

    const ring = MeshBuilder.CreateTorus(
      `p_ring_${portal.id}`,
      { diameter: portal.radius * 1.32, thickness: 0.34, tessellation: 42 },
      this.scene
    );
    ring.position.set(portal.position.x, portal.position.y + portal.radius * 0.78, portal.position.z);
    if (Math.abs(portal.position.x) > 10 && Math.abs(portal.position.z) < 8) {
      ring.rotation.y = Math.PI / 2;
    }
    ring.material = pMat;
    ring.parent = this.levelRoot;

    const outer = MeshBuilder.CreateTorus(
      `p_outer_${portal.id}`,
      { diameter: portal.radius * 1.62, thickness: 0.13, tessellation: 32 },
      this.scene
    );
    outer.position.copyFrom(ring.position);
    outer.rotation.copyFrom(ring.rotation);
    outer.material = this.makeMat(`p_out_${portal.id}`, '#E8DFD1', portal.colorHex, 0.8);
    outer.parent = this.levelRoot;

    this.portalRings.push({ ring, outer, speed: portal.mode === 'rift_run_public' ? 0.55 : 0.35 });

    const sign = MeshBuilder.CreatePlane(`p_sign_${portal.id}`, { width: 5.5, height: 1.5 }, this.scene);
    sign.position.set(portal.position.x, portal.position.y + portal.radius * 1.68 + 0.55, portal.position.z);
    sign.billboardMode = Mesh.BILLBOARDMODE_Y;
    const tex = new DynamicTexture(`p_tex_${portal.id}`, { width: 512, height: 144 }, this.scene, false);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 512, 144);
    ctx.fillStyle = 'rgba(20, 33, 61, 0.90)';
    ctx.fillRect(8, 12, 496, 120);
    ctx.strokeStyle = portal.colorHex;
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 14, 492, 116);
    ctx.fillStyle = '#F5F2EB';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(portal.label, 256, 68);
    ctx.fillStyle = '#E8DFD1';
    ctx.font = '22px sans-serif';
    ctx.fillText(portal.subtitle, 256, 108);
    tex.hasAlpha = true;
    tex.update();
    this.disposedTextures.push(tex);
    const signMat = new StandardMaterial(`p_smat_${portal.id}`, this.scene);
    signMat.diffuseTexture = tex;
    signMat.emissiveTexture = tex;
    signMat.disableLighting = true;
    signMat.useAlphaFromDiffuseTexture = true;
    this.materialPool.push(signMat);
    sign.material = signMat;
    sign.parent = this.levelRoot;
  }

  private buildMetropolisSkyline(theme: string): void {
    const isDark = theme === 'circuit_harbor' || theme === 'unknown_sanctuary';
    const stoneHex = isDark ? '#1B3448' : '#D7CBB9';
    const accentHex = isDark ? '#2D6A62' : '#B96C55';
    const glassHex = isDark ? '#2F6873' : '#527D82';

    const towerMatA = this.makeMat('sky_a', '#FFFFFF');
    towerMatA.diffuseTexture = this.makeFacadeTexture('sky_facade_a', stoneHex, glassHex, accentHex);
    towerMatA.specularColor = new Color3(0.42, 0.48, 0.52);
    towerMatA.specularPower = 64;

    const towerMatB = this.makeMat('sky_b', '#FFFFFF');
    towerMatB.diffuseTexture = this.makeFacadeTexture('sky_facade_b', isDark ? '#213E4D' : '#E2D7C6', isDark ? '#39818B' : '#426D79', isDark ? '#E0A66C' : '#C86D51');
    towerMatB.specularColor = new Color3(0.5, 0.58, 0.62);
    towerMatB.specularPower = 88;

    const crownMat = this.makeMat('sky_c', accentHex, isDark ? '#1EA8A8' : '#E9B44C');
    const trimMat = this.makeMat('sky_trim', isDark ? '#9CC3BF' : '#F2E8D7');
    const darkMat = this.makeMat('sky_shadow', isDark ? '#102433' : '#9F9A91');
    const centerZ = theme === 'plaza_daylight' ? 0 : 65;

    this.buildSkyDome(isDark, centerZ);
    // The sanctuary is wilderness: sky only, no city towers
    if (theme === 'unknown_sanctuary') return;

    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const dist = (theme === 'plaza_daylight' ? 76 : 110) + (i % 3) * 20;
      const h = 26 + ((i * 23) % 52);
      const w = 11 + ((i * 7) % 14);
      const d = w * (0.82 + (i % 4) * 0.06);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist + centerZ;
      const base = MeshBuilder.CreateBox(`tw_${i}`, { width: w, height: h, depth: d }, this.scene);
      base.position.set(x, h * 0.35 - 18, z);
      base.rotation.y = ang * 0.16;
      base.material = i % 2 === 0 ? towerMatA : towerMatB;
      base.parent = this.levelRoot;
      this.registerWorldShadow(base, true);

      // A deep podium, two setbacks and a crown make each silhouette feel architect-designed.
      const podium = MeshBuilder.CreateBox(`tw_podium_${i}`, { width: w * 1.24, height: 3.4, depth: d * 1.22 }, this.scene);
      podium.position.set(x, -15.3, z);
      podium.rotation.y = base.rotation.y;
      podium.material = darkMat;
      podium.parent = this.levelRoot;
      if (i % 2 === 0) this.registerWorldShadow(podium, true);

      const lowerSetback = MeshBuilder.CreateBox(`tw_setback_${i}`, { width: w * 0.88, height: 2.1, depth: d * 0.88 }, this.scene);
      lowerSetback.position.set(x, h * 0.58 - 17.8, z);
      lowerSetback.rotation.y = base.rotation.y;
      lowerSetback.material = crownMat;
      lowerSetback.parent = this.levelRoot;

      const crown = MeshBuilder.CreateBox(`twc_${i}`, { width: w * 0.68, height: 6 + (i % 4) * 3, depth: d * 0.68 }, this.scene);
      crown.position.set(x, h * 0.85 - 15, z);
      crown.rotation.y = base.rotation.y;
      crown.material = crownMat;
      crown.parent = this.levelRoot;

      // Vertical fins and a crown band add highlights without hundreds of tiny draw calls.
      for (let fin = -1; fin <= 1; fin += 2) {
        const blade = MeshBuilder.CreateBox(`tw_fin_${i}_${fin}`, { width: 0.24, height: h * 0.74, depth: 0.42 }, this.scene);
        blade.position.set(x + fin * (w * 0.42), h * 0.37 - 17.5, z + d * 0.505);
        blade.rotation.y = base.rotation.y;
        blade.material = trimMat;
        blade.parent = this.levelRoot;
      }
      const crownBand = MeshBuilder.CreateBox(`tw_band_${i}`, { width: w * 0.76, height: 0.32, depth: d * 0.76 }, this.scene);
      crownBand.position.set(x, h * 0.78 - 14.8, z);
      crownBand.rotation.y = base.rotation.y;
      crownBand.material = trimMat;
      crownBand.parent = this.levelRoot;
    }
  }

  /** Painted sky: deep zenith, hazy horizon matching the fog, sun glow and soft clouds. */
  private buildSkyDome(isDark: boolean, centerZ: number): void {
    const W = 2048;
    const H = 1024;
    const tex = new DynamicTexture('sky_tex', { width: W, height: H }, this.scene, true);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    const fog = this.scene.fogColor.toHexString();
    const grad = ctx.createLinearGradient(0, 0, 0, H / 2);
    grad.addColorStop(0, isDark ? '#050B1A' : '#2F6FB5');
    grad.addColorStop(0.6, isDark ? '#10233F' : '#7FB2DD');
    grad.addColorStop(1, fog);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H / 2);
    ctx.fillStyle = fog;
    ctx.fillRect(0, H / 2, W, H / 2);

    const puff = (x: number, y: number, r: number, rgb: string, alpha: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${alpha})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const sunX = W * 0.34;
    const sunY = H * 0.33;
    puff(sunX, sunY, 260, isDark ? '190,150,190' : '255,224,170', 0.6);
    puff(sunX, sunY, 46, '255,250,230', 1);

    // Deterministic pseudo-random so the sky is identical on every load.
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let c = 0; c < 38; c++) {
      const cx = 100 + rnd() * (W - 200);
      const cy = H * (0.2 + rnd() * 0.25);
      for (let i = 0; i < 26; i++) {
        puff(cx + (rnd() - 0.5) * 190, cy + (rnd() - 0.5) * 34, 14 + rnd() * 38,
          isDark ? '80,110,145' : '255,250,244', isDark ? 0.09 : 0.2);
      }
    }
    tex.update(false);
    tex.wrapU = Texture.WRAP_ADDRESSMODE;
    this.disposedTextures.push(tex);

    const mat = this.makeMat('sky_dome_mat', '#000000');
    mat.emissiveTexture = tex;
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    const dome = MeshBuilder.CreateSphere('sky_dome', { diameter: 760, segments: 32 }, this.scene);
    dome.position.z = centerZ;
    dome.material = mat;
    dome.applyFog = false;
    dome.infiniteDistance = true;
    dome.isPickable = false;
    dome.parent = this.levelRoot;
  }

  private buildCloudDeck(theme: string): void {
    if (theme === 'circuit_harbor' || theme === 'unknown_sanctuary') return;
    const mat = this.makeMat('cloud_mat', '#F8F4EC', undefined, 0.58);
    mat.specularColor = new Color3(0.08, 0.09, 0.1);
    for (let i = 0; i < 10; i++) {
      // The anchor sphere is also the animated root; child lobes create soft, layered cloud forms.
      const cloud = new TransformNode(`cl_${i}`, this.scene);
      cloud.position.set(-70 + i * 24, 34 + (i % 4) * 5, -20 + ((i * 37) % 140));
      cloud.parent = this.levelRoot;
      const lobes = [
        [-0.52, 0.28, 0.04, 0.58, 0.76, 0.7],
        [0.46, 0.18, 0.1, 0.62, 0.9, 0.72],
        [-0.06, 0.46, -0.12, 0.72, 0.82, 0.86],
      ];
      lobes.forEach(([x, y, z, sx, sy, sz], idx) => {
        const lobe = MeshBuilder.CreateSphere(`cl_${i}_lobe_${idx}`, { diameter: 1, segments: 12 }, this.scene);
        lobe.position.set(x * 10, y * 2.4, z * 5.5);
        lobe.scaling.set(sx * 10, sy * 2.8, sz * 5.2);
        lobe.material = mat;
        lobe.parent = cloud;
      });
      this.cloudMeshes.push(cloud);
    }
  }

  // ---- Modular Runner Avatar & Circuit Vehicle Rigs ----

  private createAvatarRig(
    playerId: string,
    displayName: string,
    cosmetics: PlayerCosmetics,
    isGhost: boolean,
    isVehicle: boolean
  ): AvatarRig {
    const root = new TransformNode(`av_${playerId}`, this.scene);
    root.parent = this.avatarRoot;

    const bodyGroup = new TransformNode(`bg_${playerId}`, this.scene);
    bodyGroup.parent = root;

    const alpha = isGhost ? 0.42 : 1.0;
    const suitMat = this.makeMat(`av_suit_${playerId}`, isGhost ? '#67E8F9' : '#14213D', isGhost ? '#1EA8A8' : undefined, alpha);
    const accentMat = this.makeMat(`av_acc_${playerId}`, cosmetics.accentColor, cosmetics.accentColor, isGhost ? 0.58 : 1.0);
    const creamMat = this.makeMat(`av_crm_${playerId}`, isGhost ? '#E0F2FE' : '#E8DFD1', undefined, alpha);

    // Sculpted humanoid runner rig
    const body = MeshBuilder.CreateCapsule(`bd_${playerId}`, { height: 0.9, radius: 0.27 }, this.scene);
    body.position.y = 0.98;
    body.material = suitMat;
    body.parent = bodyGroup;

    const shoulderL = MeshBuilder.CreateSphere(`shl_${playerId}`, { diameter: 0.38, segments: 12 }, this.scene);
    shoulderL.scaling.set(0.84, 0.54, 0.9);
    shoulderL.position.set(-0.3, 1.24, 0);
    shoulderL.material = accentMat;
    shoulderL.parent = bodyGroup;

    const shoulderR = shoulderL.clone(`shr_${playerId}`);
    shoulderR.position.x = 0.3;
    shoulderR.parent = bodyGroup;

    const belt = MeshBuilder.CreateCylinder(`blt_${playerId}`, { diameter: 0.56, height: 0.12, tessellation: 12 }, this.scene);
    belt.position.y = 0.72;
    belt.material = accentMat;
    belt.parent = bodyGroup;

    const head = MeshBuilder.CreateSphere(`hd_${playerId}`, { diameter: 0.48, segments: 20 }, this.scene);
    head.position.y = 1.65;
    head.material = creamMat;
    head.parent = bodyGroup;

    const visor = MeshBuilder.CreateSphere(`vs_${playerId}`, { diameter: 0.42, segments: 16 }, this.scene);
    visor.position.set(0, 1.67, 0.17);
    visor.scaling.set(1.0, 0.34, 0.52);
    visor.material = this.makeMat(`visor_glass_${playerId}`, '#19384A', '#1EA8A8', isGhost ? 0.42 : 0.9);
    visor.parent = bodyGroup;

    if (cosmetics.visorStyle === 'halo_arc') {
      const halo = MeshBuilder.CreateTorus(`hl_${playerId}`, { diameter: 0.56, thickness: 0.055, tessellation: 20 }, this.scene);
      halo.position.set(0, 1.98, 0);
      halo.material = accentMat;
      halo.parent = bodyGroup;
    } else if (cosmetics.visorStyle === 'split_crest') {
      const crest = MeshBuilder.CreateBox(`cr_${playerId}`, { width: 0.09, height: 0.22, depth: 0.4 }, this.scene);
      crest.position.set(0, 1.9, 0);
      crest.material = accentMat;
      crest.parent = bodyGroup;
    }

    const pack = MeshBuilder.CreateBox(`pk_${playerId}`, { width: 0.36, height: 0.44, depth: 0.2 }, this.scene);
    pack.position.set(0, 1.06, -0.26);
    pack.material = accentMat;
    pack.parent = bodyGroup;

    if (cosmetics.packStyle === 'twin_vane') {
      const finL = MeshBuilder.CreateBox(`fl_${playerId}`, { width: 0.08, height: 0.48, depth: 0.26 }, this.scene);
      finL.position.set(-0.24, 1.18, -0.32);
      finL.rotation.z = 0.24;
      finL.material = accentMat;
      finL.parent = bodyGroup;
      const finR = finL.clone(`fr_${playerId}`);
      finR.position.x = 0.24;
      finR.rotation.z = -0.24;
      finR.parent = bodyGroup;
    }

    const leftArm = MeshBuilder.CreateCapsule(`la_${playerId}`, { height: 0.62, radius: 0.105, tessellation: 12 }, this.scene);
    leftArm.position.set(-0.37, 0.98, 0);
    leftArm.material = creamMat;
    leftArm.parent = bodyGroup;

    const rightArm = leftArm.clone(`ra_${playerId}`);
    rightArm.position.x = 0.36;
    rightArm.parent = bodyGroup;

    const leftLeg = MeshBuilder.CreateCapsule(`ll_${playerId}`, { height: 0.64, radius: 0.125, tessellation: 12 }, this.scene);
    leftLeg.position.set(-0.15, 0.31, 0);
    leftLeg.material = suitMat;
    leftLeg.parent = bodyGroup;

    const rightLeg = leftLeg.clone(`rl_${playerId}`);
    rightLeg.position.x = 0.15;
    rightLeg.parent = bodyGroup;

    // Layered suit details, rounded joints and footwear replace the blocky prototype silhouette.
    const bootMat = this.makeMat(`boot_mat_${playerId}`, '#111F30');
    const chestPlate = MeshBuilder.CreateSphere(`chest_plate_${playerId}`, { diameter: 0.54, segments: 16 }, this.scene);
    chestPlate.position.set(0, 1.08, 0.205);
    chestPlate.scaling.set(0.78, 0.64, 0.22);
    chestPlate.material = accentMat;
    chestPlate.parent = bodyGroup;

    const collar = MeshBuilder.CreateTorus(`collar_${playerId}`, { diameter: 0.47, thickness: 0.065, tessellation: 24 }, this.scene);
    collar.position.y = 1.39;
    collar.material = bootMat;
    collar.parent = bodyGroup;

    const bootL = MeshBuilder.CreateBox(`boot_l_${playerId}`, { width: 0.25, height: 0.15, depth: 0.39 }, this.scene);
    bootL.position.set(-0.15, 0.025, 0.09);
    bootL.material = bootMat;
    bootL.parent = bodyGroup;
    const bootR = bootL.clone(`boot_r_${playerId}`);
    bootR.position.x = 0.15;
    bootR.parent = bodyGroup;

    const cuffL = MeshBuilder.CreateTorus(`cuff_l_${playerId}`, { diameter: 0.22, thickness: 0.045, tessellation: 16 }, this.scene);
    cuffL.rotation.x = Math.PI / 2;
    cuffL.position.set(-0.37, 0.78, 0);
    cuffL.material = accentMat;
    cuffL.parent = bodyGroup;
    const cuffR = cuffL.clone(`cuff_r_${playerId}`);
    cuffR.position.x = 0.37;
    cuffR.parent = bodyGroup;

    // Optional Circuit hover-coupe vehicle rig
    let vehicleGroup: TransformNode | undefined;
    let boostCone: Mesh | undefined;
    let driftRing: Mesh | undefined;
    if (isVehicle) {
      bodyGroup.setEnabled(false);
      vehicleGroup = new TransformNode(`vh_${playerId}`, this.scene);
      vehicleGroup.parent = root;

      const paintHex = cosmetics.vehiclePaint || cosmetics.accentColor || '#1EA8A8';
      const paintMat = this.makeMat(`vh_p_${playerId}`, paintHex, undefined, isGhost ? 0.55 : 1.0);
      const darkMat = this.makeMat(`vh_d_${playerId}`, '#14213D', undefined, alpha);
      const tyreMat = this.makeMat(`vh_tyre_${playerId}`, '#15171A', undefined, alpha);
      tyreMat.specularColor = new Color3(0.06, 0.06, 0.06);
      const glassMat = this.makeMat(`vh_g_${playerId}`, '#E8DFD1', '#1EA8A8', isGhost ? 0.35 : 0.85);

      this.addGloss(paintMat, 0.28);
      this.addGloss(glassMat, 0.5);

      const undertray = MeshBuilder.CreateBox(`vh_under_${playerId}`, { width: 1.62, height: 0.22, depth: 3.02 }, this.scene);
      undertray.position.y = 0.42;
      undertray.material = darkMat;
      undertray.parent = vehicleGroup;

      const chassis = MeshBuilder.CreateSphere(`vh_ch_${playerId}`, { diameter: 1.8, segments: 24 }, this.scene);
      chassis.position.y = 0.62;
      chassis.scaling.set(0.98, 0.34, 1.88);
      chassis.material = paintMat;
      chassis.parent = vehicleGroup;

      const canopy = MeshBuilder.CreateSphere(`vh_cn_${playerId}`, { diameter: 1.2, segments: 20 }, this.scene);
      canopy.position.set(0, 0.97, -0.14);
      canopy.scaling.set(0.78, 0.42, 0.94);
      canopy.material = glassMat;
      canopy.parent = vehicleGroup;

      const hoodSpine = MeshBuilder.CreateBox(`vh_spine_${playerId}`, { width: 0.12, height: 0.08, depth: 1.08 }, this.scene);
      hoodSpine.position.set(0, 0.79, 0.88);
      hoodSpine.material = darkMat;
      hoodSpine.parent = vehicleGroup;

      const sideSkirt = MeshBuilder.CreateBox(`vh_skirt_${playerId}`, { width: 0.13, height: 0.2, depth: 2.18 }, this.scene);
      sideSkirt.position.set(-0.83, 0.45, -0.08);
      sideSkirt.material = darkMat;
      sideSkirt.parent = vehicleGroup;
      const sideSkirtR = sideSkirt.clone(`vh_skirt_r_${playerId}`);
      sideSkirtR.position.x = 0.83;
      sideSkirtR.parent = vehicleGroup;

      const wing = MeshBuilder.CreateBox(`vh_wg_${playerId}`, { width: 1.85, height: 0.12, depth: 0.42 }, this.scene);
      wing.position.set(0, 1.02, -1.52);
      wing.material = darkMat;
      wing.parent = vehicleGroup;

      const tailLight = MeshBuilder.CreateBox(`vh_tl_${playerId}`, { width: 1.46, height: 0.1, depth: 0.08 }, this.scene);
      tailLight.position.set(0, 0.69, -1.68);
      tailLight.material = this.makeMat(`vh_tlm_${playerId}`, '#E07A5F', '#E07A5F');
      tailLight.parent = vehicleGroup;

      const headlightMat = this.makeMat(`vh_headlight_${playerId}`, '#FFF2C7', '#FFF2C7');
      [-0.54, 0.54].forEach((x, idx) => {
        const lamp = MeshBuilder.CreateSphere(`vh_lamp_${playerId}_${idx}`, { diameter: 0.2, segments: 12 }, this.scene);
        lamp.position.set(x, 0.62, 1.62);
        lamp.scaling.set(1.0, 0.52, 0.36);
        lamp.material = headlightMat;
        lamp.parent = vehicleGroup!;
      });

      const wheelOffsets = [
        [-0.92, 0.34, 1.02],
        [0.92, 0.34, 1.02],
        [-0.92, 0.34, -1.04],
        [0.92, 0.34, -1.04],
      ];
      wheelOffsets.forEach(([wx, wy, wz], idx) => {
        const w = MeshBuilder.CreateCylinder(`vh_w_${playerId}_${idx}`, { diameter: 0.68, height: 0.28, tessellation: 32 }, this.scene);
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, wy, wz);
        w.material = tyreMat;
        w.parent = vehicleGroup!;
        const hub = MeshBuilder.CreateCylinder(`vh_hub_${playerId}_${idx}`, { diameter: 0.3, height: 0.3, tessellation: 18 }, this.scene);
        hub.rotation.z = Math.PI / 2;
        hub.position.set(wx * 1.02, wy, wz);
        hub.material = paintMat;
        hub.parent = vehicleGroup!;
      });

      boostCone = MeshBuilder.CreateCylinder(`vh_bc_${playerId}`, { diameterTop: 0.08, diameterBottom: 0.68, height: 1.45, tessellation: 10 }, this.scene);
      boostCone.rotation.x = -Math.PI / 2;
      boostCone.position.set(0, 0.56, -2.35);
      boostCone.material = this.makeMat(`vh_bcm_${playerId}`, '#E9B44C', '#E9B44C', 0.85);
      boostCone.setEnabled(false);
      boostCone.parent = vehicleGroup;

      driftRing = MeshBuilder.CreateTorus(`vh_dr_${playerId}`, { diameter: 2.3, thickness: 0.1, tessellation: 24 }, this.scene);
      driftRing.position.set(0, 0.22, -0.3);
      driftRing.material = this.makeMat(`vh_drm_${playerId}`, '#1EA8A8', '#1EA8A8', 0.82);
      driftRing.setEnabled(false);
      driftRing.parent = vehicleGroup;
    }

    const shadowDisc = MeshBuilder.CreateDisc(`sh_${playerId}`, { radius: isVehicle ? 1.45 : 0.48, tessellation: 18 }, this.scene);
    shadowDisc.rotation.x = Math.PI / 2;
    shadowDisc.position.y = 0.03;
    shadowDisc.material = this.makeMat(`sh_mat_${playerId}`, '#0B1320', undefined, isGhost ? 0.12 : 0.32);
    shadowDisc.parent = root;

    const trailRing = MeshBuilder.CreateTorus(`tr_${playerId}`, { diameter: 0.92, thickness: 0.09, tessellation: 18 }, this.scene);
    trailRing.rotation.x = Math.PI / 2;
    trailRing.position.y = 0.9;
    trailRing.material = accentMat;
    trailRing.setEnabled(false);
    trailRing.parent = root;

    const plateTexture = new DynamicTexture(`pltx_${playerId}`, { width: 320, height: 72 }, this.scene, false);
    this.disposedTextures.push(plateTexture);
    const plateSprite = MeshBuilder.CreatePlane(`plsp_${playerId}`, { width: 2.3, height: 0.52 }, this.scene);
    plateSprite.position.y = isVehicle ? 2.05 : 2.42;
    plateSprite.billboardMode = Mesh.BILLBOARDMODE_ALL;
    const plateMat = new StandardMaterial(`plmt_${playerId}`, this.scene);
    plateMat.diffuseTexture = plateTexture;
    plateMat.emissiveTexture = plateTexture;
    plateMat.disableLighting = true;
    plateMat.useAlphaFromDiffuseTexture = true;
    this.materialPool.push(plateMat);
    plateSprite.material = plateMat;
    plateSprite.parent = root;

    const rig: AvatarRig = {
      root,
      bodyGroup,
      body,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      shadowDisc,
      trailRing,
      plateSprite,
      plateTexture,
      currentPlateKey: '',
      isVehicle,
      vehicleGroup,
      boostCone,
      driftRing,
      phase: 0,
      targetPos: new Vector3(0, 1, 0),
      targetYaw: 0,
      targetDashing: false,
      targetGrounded: true,
      targetSliding: false,
      targetWallRun: 0,
      targetBoost: false,
      targetDriftCharge: 0,
      targetFinished: false,
    };
    this.drawNameplate(rig, displayName, null, isGhost);
    this.attachModel(rig, playerId, isGhost);
    return rig;
  }

  private drawNameplate(rig: AvatarRig, name: string, bubble: string | null, isGhost: boolean): void {
    const key = `${name}|${bubble ?? ''}|${isGhost}`;
    if (rig.currentPlateKey === key) return;
    rig.currentPlateKey = key;

    const ctx = rig.plateTexture.getContext() as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, 320, 72);
    if (bubble) {
      ctx.fillStyle = 'rgba(233, 180, 76, 0.96)';
      ctx.fillRect(24, 2, 272, 30);
      ctx.fillStyle = '#14213D';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(bubble.slice(0, 26), 160, 23);
    }
    ctx.fillStyle = isGhost ? 'rgba(30, 168, 168, 0.88)' : 'rgba(20, 33, 61, 0.84)';
    ctx.fillRect(52, 36, 216, 32);
    ctx.fillStyle = '#F5F2EB';
    ctx.font = '600 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name.slice(0, 18), 160, 58);
    rig.plateTexture.hasAlpha = true;
    rig.plateTexture.update();
  }

  /** Swap the procedural stand-in for the authored model once it has loaded. */
  private attachModel(rig: AvatarRig, playerId: string, isGhost: boolean): void {
    const create = rig.isVehicle ? createCoupe : createRunner;
    void create(this.scene, playerId)
      .then((model) => {
        if (this.disposed || rig.root.isDisposed()) return model.dispose();
        rig.model = model;
        model.node.parent = rig.root;
        model.meshes.forEach((mesh) => {
          if (isGhost) mesh.visibility = 0.42;
          else this.shadowGenerator?.addShadowCaster(mesh);
        });
        if (rig.isVehicle) {
          // Keep boost and drift effects; hide only the primitive bodywork.
          rig.vehicleGroup?.getChildMeshes().forEach((mesh) => {
            if (mesh !== rig.boostCone && mesh !== rig.driftRing) mesh.setEnabled(false);
          });
        } else {
          rig.bodyGroup.setEnabled(false);
        }
      })
      .catch((error: unknown) => console.warn('[District] avatar model failed, keeping fallback', error));
  }

  private disposeRig(rig: AvatarRig): void {
    rig.model?.dispose();
    rig.root.dispose(false, true);
  }

  // ---- Snapshot Sync & Reconciliation ----

  applySnapshot(snapshot: RaceSnapshot): void {
    this.lastServerTick = snapshot.serverTick;
    this.lastRaceStartTick = snapshot.startTick;
    this.coopState = snapshot.coopState ?? null;

    if (snapshot.phase === 'COUNTDOWN' && snapshot.countdownSecondsLeft !== this.lastCountdownSec) {
      this.lastCountdownSec = snapshot.countdownSecondsLeft;
      if (snapshot.countdownSecondsLeft > 0) this.audio.playCountdownTick(false);
    } else if (this.lastPhase === 'COUNTDOWN' && snapshot.phase === 'ACTIVE') {
      this.audio.playCountdownTick(true);
      this.onEventBanner?.(this.isCircuit ? 'LIGHTS OUT!' : 'GO!', 'success');
    }
    this.lastPhase = snapshot.phase;

    const seen = new Set<string>();
    for (const p of snapshot.players) {
      seen.add(p.playerId);
      let rig = this.avatars.get(p.playerId);
      if (!rig) {
        rig = this.createAvatarRig(p.playerId, p.displayName, p.cosmetics, false, this.isCircuit);
        rig.root.position.set(p.position.x, p.position.y, p.position.z);
        rig.targetPos.set(p.position.x, p.position.y, p.position.z);
        this.avatars.set(p.playerId, rig);
      }

      const bubble = p.emote
        ? EMOTE_LABELS[p.emote]
        : p.quickMessage
        ? QUICK_MESSAGES[p.quickMessage]
        : null;
      this.drawNameplate(rig, p.displayName, bubble, false);

      if (p.playerId === this.localUserId) {
        this.reconcileLocalPlayer(p, snapshot);
      } else {
        rig.targetPos.set(p.position.x, p.position.y, p.position.z);
        rig.targetYaw = p.facing;
        rig.targetDashing = p.dashing;
        rig.targetGrounded = p.grounded;
        rig.targetSliding = Boolean(p.sliding);
        rig.targetWallRun = p.wallRunning ?? 0;
        rig.targetBoost = (p.speedBoostTicks ?? 0) > 0;
        rig.targetDriftCharge = p.driftCharge ?? 0;
        rig.targetFinished = p.status === 'finished';
      }
    }

    for (const [uid, rig] of this.avatars.entries()) {
      if (!seen.has(uid) && uid !== this.localUserId) {
        this.disposeRig(rig);
        this.avatars.delete(uid);
      }
    }

    // Update checkpoint visual state
    if (this.manifest) {
      const localCp = this.localState.lastCheckpointOrder;
      for (const cp of this.manifest.checkpoints) {
        const cm = this.checkpointMeshes.get(cp.id);
        if (!cm) continue;
        const cleared = cp.order <= localCp;
        cm.mat.diffuseColor = hexToColor3(cleared ? '#40916C' : '#1EA8A8');
        cm.mat.emissiveColor = hexToColor3(cleared ? '#40916C' : '#1EA8A8').scale(cleared ? 0.55 : 0.25);
        cm.flagL.position.y = (cp.respawnPoint.y - 0.8) + (cleared ? 5.8 : 5.2);
        cm.flagR.position.y = cm.flagL.position.y;
      }
    }

    // Update co-op switch / bridge / relic visual states
    if (this.coopState) {
      const activeSw = new Set(this.coopState.activeSwitchIds);
      const collectedRel = new Set(this.coopState.collectedRelicIds);

      for (const [, bridge] of this.coopBridgeMeshes.entries()) {
        const unlocked = activeSw.has(bridge.requiresSwitchId);
        bridge.mat.alpha = unlocked ? 1.0 : 0.22;
        bridge.mat.wireframe = !unlocked;
        bridge.mat.emissiveColor = unlocked ? new Color3(0.08, 0.3, 0.22) : new Color3(0.03, 0.08, 0.06);
      }
      for (const [swId, swVisual] of this.coopSwitchMeshes.entries()) {
        const active = activeSw.has(swId);
        swVisual.pad.position.y = swVisual.baseY - (active ? 0.14 : 0);
        swVisual.mat.emissiveColor = active ? new Color3(0.15, 0.65, 0.55) : new Color3(0.08, 0.2, 0.2);
      }
      for (const [relId, node] of this.coopRelicMeshes.entries()) {
        node.setEnabled(!collectedRel.has(relId));
      }
    }
  }

  private reconcileLocalPlayer(serverState: PlayerSnapshotState, snapshot: RaceSnapshot): void {
    if (!this.manifest) return;
    this.pendingInputs = this.pendingInputs.filter((entry) => entry.seq > serverState.lastAckSeq);

    const prevVisualPos = { ...this.localState.position };
    const drift = Math.hypot(
      serverState.position.x - this.localState.position.x,
      serverState.position.y - this.localState.position.y,
      serverState.position.z - this.localState.position.z
    );

    const maxDrift = this.isCircuit ? 1.45 : 0.72;
    if (drift > maxDrift || snapshot.phase !== 'ACTIVE') {
      let replay: MovementState = {
        ...this.localState,
        position: { ...serverState.position },
        velocity: { ...serverState.velocity },
        facing: serverState.facing,
        grounded: serverState.grounded,
        lastCheckpointOrder: serverState.lastCheckpointOrder,
        checkpointSplitsMs: [...serverState.checkpointSplitsMs],
        dashCooldownTicks: serverState.dashCooldownTicks,
        finished: serverState.status === 'finished',
        flowScore: serverState.flowScore ?? this.localState.flowScore,
      };
      let replayVeh: VehicleExtraState = {
        ...this.localVehicle,
        heading: serverState.facing,
        speed: Math.hypot(serverState.velocity.x, serverState.velocity.z),
        lap: serverState.lap ?? this.localVehicle.lap,
        driftCharge: serverState.driftCharge ?? this.localVehicle.driftCharge,
        boostTicks: serverState.speedBoostTicks ?? this.localVehicle.boostTicks,
      };

      const frozen = snapshot.phase === 'WAITING' || snapshot.phase === 'COUNTDOWN';
      const activeSwitches = this.coopState ? new Set(this.coopState.activeSwitchIds) : undefined;
      for (const p of this.pendingInputs) {
        if (this.isCircuit) {
          const res = stepCircuitVehicle(
            replay,
            replayVeh,
            p.input,
            this.manifest,
            p.tick,
            snapshot.startTick,
            frozen,
            SIMULATION_CONFIG.fixedDt
          );
          replay = res.nextState;
          replayVeh = res.nextExtra;
        } else {
          const res = stepMovement(
            replay,
            p.input,
            this.manifest,
            p.tick,
            snapshot.startTick,
            frozen,
            SIMULATION_CONFIG.fixedDt,
            activeSwitches
          );
          replay = res.nextState;
        }
      }
      this.localState = replay;
      this.localVehicle = replayVeh;

      if (drift < 4.5) {
        this.visualErrorOffset.x += prevVisualPos.x - this.localState.position.x;
        this.visualErrorOffset.y += prevVisualPos.y - this.localState.position.y;
        this.visualErrorOffset.z += prevVisualPos.z - this.localState.position.z;
      }
    }
    this.simTick = Math.max(this.simTick, snapshot.serverTick);
  }

  private burst(kind: BurstKind, count: number): void {
    if (this.settings.reducedMotion) return;
    const p = this.localState.position;
    this.fx ??= new DistrictFx(this.scene);
    this.fx.burst(kind, p.x, p.y + (kind === 'dust' ? 0.12 : 0.9), p.z, count);
  }

  private handleMovementEvents(events: MovementEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'jump' || ev.type === 'slide' || ev.type === 'vault') this.burst('dust', 7);
      else if (ev.type === 'land' && ev.impactSpeed > 6) this.burst('dust', 14);
      else if (ev.type === 'dash' || ev.type === 'boost' || ev.type === 'wall_jump') this.burst('spark', 16);
      else if (ev.type === 'checkpoint' || ev.type === 'respawn') this.burst('spark', 24);
      else if (ev.type === 'finish') this.burst('confetti', 90);
      switch (ev.type) {
        case 'jump':
          this.audio.playJump();
          break;
        case 'land':
          this.audio.playLand(ev.impactSpeed);
          break;
        case 'dash':
          this.audio.playDash();
          break;
        case 'slide':
          this.audio.playSlide();
          break;
        case 'wall_run_start':
          this.audio.playWallRun();
          break;
        case 'vault':
          this.audio.playVault();
          break;
        case 'boost':
          this.audio.playBoost();
          this.onEventBanner?.('SPEED BOOST', 'info');
          break;
        case 'flow_up':
          if (ev.flowTier > this.lastFlowTier) {
            this.lastFlowTier = ev.flowTier;
            this.audio.playFlowUp(ev.flowTier);
            this.onEventBanner?.(`FLOW TIER ${ev.flowTier}`, 'success');
          }
          break;
        case 'respawn':
          this.audio.playRespawn();
          this.onEventBanner?.(
            ev.checkpointOrder > 0 ? `Respawned at Checkpoint ${ev.checkpointOrder}` : 'Respawned at start',
            'info'
          );
          break;
        case 'checkpoint':
          this.audio.playCheckpoint();
          this.onEventBanner?.(`${ev.label} · ${(ev.splitMs / 1000).toFixed(2)}s`, 'success');
          break;
        case 'finish':
          this.audio.playFinish();
          break;
        case 'hazard_blocked':
          this.audio.playBlocked();
          break;
      }
    }
  }

  // ---- Render Loop ----

  private update(dt: number): void {
    this.fx?.update(dt);
    const speeding = this.localState.dashActiveTicks > 0 || (this.isCircuit ? this.localVehicle.boostTicks > 0 || this.localVehicle.drifting : this.localState.speedBoostTicks > 0);
    if (speeding) this.burst('spark', 2);
    if (!this.manifest) return;
    this.animTime += dt;

    // Scroll boost pads & wall-run chevron textures
    if (!this.settings.reducedMotion) {
      for (const tex of this.scrollingTextures) {
        tex.vOffset -= dt * 1.45;
      }
      for (const cl of this.cloudMeshes) {
        cl.position.x += dt * 0.8;
        if (cl.position.x > 130) cl.position.x = -110;
      }
    }

    // Rotate floating relics
    for (const [, node] of this.coopRelicMeshes.entries()) {
      node.rotation.y += dt * 1.4;
      node.position.y += Math.sin(this.animTime * 2.5) * dt * 0.14;
    }

    // Step fixed 30Hz local prediction
    this.simAccum += dt;
    let steps = 0;
    const activeSwitches = this.coopState ? new Set(this.coopState.activeSwitchIds) : undefined;
    while (this.simAccum >= SIMULATION_CONFIG.fixedDt && steps < 4) {
      this.simAccum -= SIMULATION_CONFIG.fixedDt;
      this.simTick += 1;
      steps += 1;

      const frozen = this.lastPhase === 'WAITING' || this.lastPhase === 'COUNTDOWN';
      this.inputSeq += 1;
      const norm: NormalizedInput = {
        seq: this.inputSeq,
        moveX: this.inputState.moveX,
        moveY: this.inputState.moveY,
        cameraYaw: this.cameraYaw,
        jumpPressed: this.inputState.jumpPressed,
        dashPressed: this.inputState.dashPressed,
        slidePressed: this.inputState.slidePressed,
      };

      if (this.isCircuit) {
        const res = stepCircuitVehicle(
          this.localState,
          this.localVehicle,
          norm,
          this.manifest,
          this.simTick,
          this.lastRaceStartTick,
          frozen,
          SIMULATION_CONFIG.fixedDt
        );
        this.localState = res.nextState;
        this.localVehicle = res.nextExtra;
        this.handleMovementEvents(res.events);
        // Gently align chase camera behind vehicle heading during Circuit racing
        if (!frozen && Math.abs(this.localVehicle.speed) > 2) {
          let d = this.localVehicle.heading - this.cameraYaw;
          while (d > Math.PI) d -= Math.PI * 2;
          while (d < -Math.PI) d += Math.PI * 2;
          this.cameraYaw += d * 0.08;
        }
      } else {
        const res = stepMovement(
          this.localState,
          norm,
          this.manifest,
          this.simTick,
          this.lastRaceStartTick,
          frozen,
          SIMULATION_CONFIG.fixedDt,
          activeSwitches
        );
        this.localState = res.nextState;
        this.handleMovementEvents(res.events);
      }

      this.pendingInputs.push({ seq: this.inputSeq, tick: this.simTick, input: norm });
      if (this.pendingInputs.length > 48) {
        this.pendingInputs.shift();
      }

      if (this.onSendInput) {
        this.onSendInput({
          seq: this.inputSeq,
          clientTick: this.simTick,
          moveX: quantizeAxis(norm.moveX),
          moveY: quantizeAxis(norm.moveY),
          cameraYaw: quantizeYaw(norm.cameraYaw),
          jumpPressed: norm.jumpPressed,
          dashPressed: norm.dashPressed,
          slidePressed: norm.slidePressed,
        });
      }
    }

    const decay = Math.min(1, dt * 12);
    this.visualErrorOffset.scaleInPlace(1 - decay);

    // Moving platforms
    for (const prim of this.manifest.collision) {
      if (!prim.moving) continue;
      const mesh = this.dynamicMeshes.get(prim.id);
      if (!mesh) continue;
      const dyn = getDynamicBox(prim, this.simTick, SIMULATION_CONFIG.tickRateHz);
      mesh.position.set(dyn.center.x, dyn.center.y, dyn.center.z);
    }

    // Timing gate hazards
    let anyHazardWarning = false;
    for (const haz of this.manifest.hazards) {
      const hm = this.hazardMeshes.get(haz.id);
      if (!hm) continue;
      const st = evaluateHazardState(haz, this.simTick);
      if (st.phase === 'closed') {
        hm.bar.position.y = haz.position.y;
        hm.mat.diffuseColor = hexToColor3('#C86D51');
        hm.mat.emissiveColor = hexToColor3('#C86D51').scale(0.5);
        hm.mat.alpha = 0.94;
      } else if (st.phase === 'warning') {
        anyHazardWarning = true;
        hm.bar.position.y = haz.position.y + (1 - st.progress) * 2.8;
        hm.mat.diffuseColor = hexToColor3('#E9B44C');
        hm.mat.emissiveColor = hexToColor3('#E9B44C').scale(0.55);
        hm.mat.alpha = 0.65;
      } else {
        hm.bar.position.y = haz.position.y + 4.4;
        hm.mat.diffuseColor = hexToColor3('#40916C');
        hm.mat.emissiveColor = hexToColor3('#40916C').scale(0.28);
        hm.mat.alpha = 0.25;
      }
    }

    // Plaza kinetic sculptures & portal rotation
    if (!this.settings.reducedMotion) {
      for (const p of this.portalRings) {
        p.ring.rotation.z += dt * p.speed;
        p.outer.rotation.z -= dt * p.speed * 0.65;
      }
      if (this.plazaSculptRing) {
        this.plazaSculptRing.rotation.y += dt * 0.36;
      }
      if (this.plazaOuterRing) {
        this.plazaOuterRing.rotation.x += dt * 0.22;
      }
      for (const ripple of this.plazaRippleMeshes) {
        const pulse = 1 + Math.sin(this.animTime * 0.9 + ripple.phase) * 0.018;
        ripple.mesh.scaling.set(pulse, pulse, 1);
      }
      if (this.waterMesh) {
        this.waterMesh.position.y = (this.manifest.killY + 1.4) + Math.sin(this.animTime * 0.9) * 0.14;
      }
    }

    // Update local & remote avatar rigs
    for (const [uid, rig] of this.avatars.entries()) {
      if (uid === this.localUserId) {
        rig.root.position.set(
          this.localState.position.x + this.visualErrorOffset.x,
          this.localState.position.y + this.visualErrorOffset.y,
          this.localState.position.z + this.visualErrorOffset.z
        );
        rig.root.rotation.y = this.localState.facing;
        const speed = Math.hypot(this.localState.velocity.x, this.localState.velocity.z);
        this.animateRig(
          rig,
          dt,
          speed,
          this.localState.grounded,
          this.localState.dashActiveTicks > 0,
          this.localState.slideActiveTicks > 0,
          this.localState.wallRunSide,
          (this.isCircuit ? this.localVehicle.boostTicks : this.localState.speedBoostTicks) > 0,
          this.isCircuit ? this.localVehicle.driftCharge : 0,
          this.localState.finished
        );
      } else {
        const prev = rig.root.position.clone();
        const lerp = Math.min(1, dt * 11);
        Vector3.LerpToRef(prev, rig.targetPos, lerp, rig.root.position);
        const speed = Vector3.Distance(prev, rig.root.position) / Math.max(0.001, dt);
        let dYaw = rig.targetYaw - rig.root.rotation.y;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        rig.root.rotation.y += dYaw * lerp;
        this.animateRig(
          rig,
          dt,
          speed,
          rig.targetGrounded,
          rig.targetDashing,
          rig.targetSliding,
          rig.targetWallRun,
          rig.targetBoost,
          rig.targetDriftCharge,
          rig.targetFinished
        );
      }
    }

    // Ghost replay runner
    if (this.ghostRig && this.activeGhost && this.lastPhase === 'ACTIVE' && this.lastRaceStartTick !== null) {
      const elapsedTick = Math.max(0, this.simTick - this.lastRaceStartTick);
      const samples = this.activeGhost.samples;
      if (samples.length >= 2) {
        let idx = 0;
        while (idx < samples.length - 1 && samples[idx + 1].t < elapsedTick) idx += 1;
        const a = samples[idx];
        const b = samples[Math.min(samples.length - 1, idx + 1)];
        const span = Math.max(0.001, b.t - a.t);
        const t = Math.max(0, Math.min(1, (elapsedTick - a.t) / span));
        this.ghostRig.root.position.set(
          a.x + (b.x - a.x) * t,
          a.y + (b.y - a.y) * t,
          a.z + (b.z - a.z) * t
        );
        this.ghostRig.root.rotation.y = a.yaw;
        this.animateRig(this.ghostRig, dt, 6, true, a.dashing, false, 0, a.dashing, 0, false);
      }
    }

    // Smooth chase camera with subtle wall-run / boost FOV feel
    const targetX = this.localState.position.x + this.visualErrorOffset.x;
    const targetY = this.localState.position.y + this.visualErrorOffset.y + (this.isCircuit ? 2.1 : 1.85);
    const targetZ = this.localState.position.z + this.visualErrorOffset.z;

    const boostActive = (this.isCircuit ? this.localVehicle.boostTicks : this.localState.speedBoostTicks) > 0;
    const desiredDist =
      (this.localState.dashActiveTicks > 0 || boostActive) && !this.settings.reducedMotion
        ? this.cameraDist + 1.5
        : this.cameraDist;

    const horizDist = Math.cos(this.cameraPitch) * desiredDist;
    const desiredCamPos = new Vector3(
      targetX - Math.sin(this.cameraYaw) * horizDist,
      targetY + Math.sin(this.cameraPitch) * desiredDist,
      targetZ - Math.cos(this.cameraYaw) * horizDist
    );
    const desiredLook = new Vector3(
      targetX + Math.sin(this.cameraYaw) * (this.isCircuit ? 2.8 : 1.5),
      targetY + 0.2,
      targetZ + Math.cos(this.cameraYaw) * (this.isCircuit ? 2.8 : 1.5)
    );

    // Pull the camera in front of any wall or deck between it and the player
    const anchor = new Vector3(targetX, targetY, targetZ);
    const toCam = desiredCamPos.subtract(anchor);
    const reach = toCam.length();
    toCam.scaleInPlace(1 / reach);
    const hit = this.scene.pickWithRay(new Ray(anchor, toCam, reach), (m) => m.metadata?.blocksCamera === true);
    const blocked = Boolean(hit?.hit);
    if (blocked) desiredCamPos.copyFrom(anchor.add(toCam.scale(Math.max(1.2, hit!.distance - 0.4))));

    const camLerp = this.settings.reducedMotion || blocked ? 1 : 1 - Math.exp(-dt * 12);
    Vector3.LerpToRef(this.cameraPos, desiredCamPos, camLerp, this.cameraPos);
    Vector3.LerpToRef(this.cameraLookAt, desiredLook, camLerp, this.cameraLookAt);

    const activeCam = this.scene.activeCamera;
    if (activeCam) {
      activeCam.position.copyFrom(this.cameraPos);
      if ('setTarget' in activeCam) {
        (activeCam as { setTarget: (v: Vector3) => void }).setTarget(this.cameraLookAt);
      }
      if ('fov' in activeCam && !this.settings.reducedMotion) {
        const targetFov = boostActive || this.localState.dashActiveTicks > 0 ? 0.97 : this.localState.slideActiveTicks > 0 ? 0.94 : 0.92;
        const curr = (activeCam as { fov: number }).fov;
        (activeCam as { fov: number }).fov = curr + (targetFov - curr) * (1 - Math.exp(-dt * 4));
      }
      if ('rotation' in activeCam && !this.settings.reducedMotion) {
        const targetRoll = this.localState.wallRunSide * 0.025;
        this.cameraRoll += (targetRoll - this.cameraRoll) * Math.min(1, dt * 8);
        (activeCam as { rotation: Vector3 }).rotation.z = this.cameraRoll;
      }
    }

    // Throttled HUD metrics (12 Hz)
    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.08 && this.onHudUpdate) {
      this.hudThrottleAccum = 0;
      let activePortal: ActivePortalHint | null = null;
      if (this.manifest.portals) {
        for (const p of this.manifest.portals) {
          const dist = Math.hypot(
            this.localState.position.x - p.position.x,
            this.localState.position.z - p.position.z
          );
          if (dist <= p.radius + 1.4) {
            activePortal = { id: p.id, label: p.label, subtitle: p.subtitle, mode: p.mode };
            break;
          }
        }
      }
      const elapsedTicks =
        this.lastPhase === 'ACTIVE' && this.lastRaceStartTick !== null
          ? Math.max(0, this.lastServerTick - this.lastRaceStartTick)
          : 0;
      this.onHudUpdate({
        dashCooldownRatio: this.localState.dashCooldownTicks / (this.isCircuit ? 120 : SIMULATION_CONFIG.dashCooldownTicks),
        dashReady: this.localState.dashCooldownTicks === 0,
        speed: Math.hypot(this.localState.velocity.x, this.localState.velocity.z),
        grounded: this.localState.grounded,
        activePortal,
        checkpointOrder: this.localState.lastCheckpointOrder,
        checkpointTotal: this.manifest.checkpoints.length,
        hazardWarning: anyHazardWarning,
        fps: Math.round(this.engine.getFps()),
        elapsedRaceMs: Math.round((elapsedTicks / SIMULATION_CONFIG.tickRateHz) * 1000),
        flowScore: Math.round(this.localState.flowScore),
        flowTier: getFlowTier(this.localState.flowScore),
        sliding: this.localState.slideActiveTicks > 0,
        wallRunning: this.localState.wallRunSide,
        boostActive,
        lap: this.localVehicle.lap,
        lapsTotal: this.manifest.lapsTotal ?? 1,
        driftCharge: Math.round(this.localVehicle.driftCharge),
        isCircuit: this.isCircuit,
        isCoop: this.isCoop,
        coopSwitchesActive: this.coopState?.activeSwitchIds.filter((id) => id !== SANCTUARY_OPEN).length ?? 0,
        coopSwitchesTotal: (this.manifest.coopSwitches ?? []).length,
        coopRelicsCollected: this.coopState?.collectedRelicIds.length ?? 0,
        coopRelicsTotal: (this.manifest.coopRelics ?? []).length,
        sanctuaryUnlocked: Boolean(this.coopState?.sanctuaryUnlocked),
      });
    }
  }

  private animateRig(
    rig: AvatarRig,
    dt: number,
    speed: number,
    grounded: boolean,
    dashing: boolean,
    sliding: boolean,
    wallRunSide: -1 | 0 | 1,
    boosting: boolean,
    driftCharge: number,
    finished: boolean
  ): void {
    if (rig.isVehicle && rig.vehicleGroup) {
      rig.vehicleGroup.rotation.z = 0;
      rig.vehicleGroup.rotation.x = boosting ? -0.05 : 0;
      if (rig.boostCone) {
        rig.boostCone.setEnabled(boosting || dashing);
        if (boosting || dashing) {
          rig.boostCone.scaling.set(1, 0.9 + Math.sin(this.animTime * 6) * 0.06, 1);
        }
      }
      if (rig.driftRing) {
        rig.driftRing.setEnabled(driftCharge > 15);
      }
      rig.trailRing.setEnabled(false);
      return;
    }

    rig.trailRing.setEnabled(dashing || boosting);
    if (dashing || boosting) {
      rig.trailRing.rotation.z += dt * 11;
    }

    if (rig.model) {
      rig.model.node.rotation.z = wallRunSide * 0.3;
      if (finished) rig.model.play('Cheer');
      else if (sliding) rig.model.play('Lie_Idle');
      else if (dashing) rig.model.play('Dodge_Forward', 1.4);
      else if (!grounded && wallRunSide === 0) rig.model.play('Jump_Idle');
      else if (speed > 4.5 || wallRunSide !== 0) rig.model.play('Running_A', Math.max(0.8, Math.min(1.6, speed / 7)));
      else if (speed > 0.35) rig.model.play('Walking_A', Math.max(0.7, speed / 2.5));
      else rig.model.play('Idle');
      return;
    }

    if (finished) {
      rig.phase += dt * 7;
      rig.bodyGroup.position.y = Math.abs(Math.sin(rig.phase)) * 0.35;
      rig.leftArm.rotation.x = -2.4;
      rig.rightArm.rotation.x = -2.4;
      rig.bodyGroup.rotation.x = 0;
      rig.bodyGroup.rotation.z = 0;
      return;
    }

    if (sliding) {
      rig.bodyGroup.position.y = -0.34;
      rig.bodyGroup.rotation.x = -0.58;
      rig.bodyGroup.rotation.z = 0;
      rig.leftLeg.rotation.x = 1.15;
      rig.rightLeg.rotation.x = 0.25;
      rig.leftArm.rotation.x = -0.5;
      rig.rightArm.rotation.x = 0.4;
      return;
    }

    rig.bodyGroup.position.y = 0;

    if (wallRunSide !== 0) {
      rig.bodyGroup.rotation.z = wallRunSide * 0.42;
      rig.bodyGroup.rotation.x = 0.14;
      rig.phase += dt * 13;
      const s = Math.sin(rig.phase);
      rig.leftLeg.rotation.x = s * 0.7;
      rig.rightLeg.rotation.x = -s * 0.7;
      rig.leftArm.rotation.x = -s * 0.55;
      rig.rightArm.rotation.x = s * 0.55;
      return;
    }

    rig.bodyGroup.rotation.z = 0;
    if (dashing) {
      rig.bodyGroup.rotation.x = 0.42;
      return;
    }

    rig.bodyGroup.rotation.x = speed > 6.5 ? 0.16 : 0;

    if (!grounded) {
      rig.leftLeg.rotation.x = -0.38;
      rig.rightLeg.rotation.x = 0.42;
      rig.leftArm.rotation.x = -0.78;
      rig.rightArm.rotation.x = -0.78;
    } else if (speed > 0.35) {
      rig.phase += dt * Math.min(15, speed * 2.25);
      const s = Math.sin(rig.phase);
      rig.leftLeg.rotation.x = s * 0.68;
      rig.rightLeg.rotation.x = -s * 0.68;
      rig.leftArm.rotation.x = -s * 0.58;
      rig.rightArm.rotation.x = s * 0.58;
    } else {
      // Subtle idle breathing
      const breath = Math.sin(this.animTime * 2.2) * 0.025;
      rig.bodyGroup.position.y = breath;
      rig.leftLeg.rotation.x *= 0.85;
      rig.rightLeg.rotation.x *= 0.85;
      rig.leftArm.rotation.x *= 0.85;
      rig.rightArm.rotation.x *= 0.85;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    window.removeEventListener('resize', this.handleResize);
    this.clearLevel();
    for (const rig of this.avatars.values()) {
      this.disposeRig(rig);
    }
    this.avatars.clear();
    this.renderingPipeline?.dispose();
    this.renderingPipeline = null;
    this.glowLayer?.dispose();
    this.glowLayer = null;
    this.shadowGenerator?.dispose();
    this.shadowGenerator = null;
    this.shadowMapSize = 0;
    this.scene.dispose();
    this.engine.dispose();
  }
}
