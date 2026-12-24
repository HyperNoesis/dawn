import { z } from 'zod';
import type { Vec3 } from './types';

export const Vec3Schema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  z: z.number().finite(),
});

export interface AABB {
  min: Vec3;
  max: Vec3;
}

export type PrimitiveRole =
  | 'deck'
  | 'safe'
  | 'shortcut'
  | 'trim'
  | 'wall'
  | 'apron'
  | 'plaza_stone'
  | 'plaza_accent'
  | 'wallrun'
  | 'boost'
  | 'decor_tree'
  | 'decor_arch'
  | 'bridge_coop'
  | 'road'
  | 'curb';

export interface CollisionPrimitive {
  id: string;
  kind: 'box' | 'ramp' | 'pillar' | 'decor';
  position: Vec3;
  size: Vec3;
  rotationY?: number;
  role: PrimitiveRole;
  rampAxis?: '+z' | '-z' | '+x' | '-x';
  /** Optional bridge unlocked by a cooperative switch in The Unknown */
  requiresSwitchId?: string;
  /** Optional boost velocity surge when stepped on */
  boostPower?: number;
  moving?: {
    axis: 'x' | 'y' | 'z';
    amplitude: number;
    periodTicks: number;
    phaseOffset: number;
  };
}

export interface TriggerVolume {
  id: string;
  position: Vec3;
  size: Vec3;
}

export interface CheckpointDef {
  id: string;
  order: number;
  label: string;
  trigger: TriggerVolume;
  respawnPoint: Vec3;
  respawnYaw: number;
}

export interface HazardGateDef {
  id: string;
  label: string;
  type: 'timing_gate' | 'pulse_barrier';
  position: Vec3;
  size: Vec3;
  periodTicks: number;
  closedDurationTicks: number;
  warningDurationTicks: number;
  phaseOffset: number;
}

export interface PortalDef {
  id: string;
  label: string;
  subtitle: string;
  mode: 'rift_run_public' | 'practice' | 'daily_rift' | 'circuit_race' | 'unknown_coop' | 'creator_hub';
  position: Vec3;
  radius: number;
  colorHex: string;
}

export interface CoopSwitchDef {
  id: string;
  label: string;
  position: Vec3;
  radius: number;
  unlocksBridgeId: string;
  /** Hold duration in ticks once stepped off so solo testers can also progress cleanly */
  holdTicks: number;
  colorHex: string;
}

export interface CoopRelicDef {
  id: string;
  label: string;
  position: Vec3;
}

export interface RouteNodeDef {
  id: string;
  nextIds: string[];
  required: boolean;
}

export interface CourseManifest {
  mapId: string;
  version: number;
  title: string;
  subtitle: string;
  category?: 'rift_run' | 'plaza' | 'circuit' | 'unknown';
  difficulty?: 'Intro' | 'Standard' | 'Technical' | 'Master';
  theme:
    | 'plaza_daylight'
    | 'heights_first_light'
    | 'daily_skyway'
    | 'terracotta_canopy'
    | 'azure_spire'
    | 'circuit_solaris'
    | 'circuit_harbor'
    | 'unknown_sanctuary';
  rulesVersion: string;
  timeLimitMs: number;
  lapsTotal?: number;
  bounds: AABB;
  killY: number;
  spawnPoints: Vec3[];
  spawnYaw: number;
  collision: CollisionPrimitive[];
  checkpoints: CheckpointDef[];
  routeGraph: RouteNodeDef[];
  hazards: HazardGateDef[];
  finishTrigger: TriggerVolume | null;
  portals?: PortalDef[];
  coopSwitches?: CoopSwitchDef[];
  coopRelics?: CoopRelicDef[];
  checksum: string;
  authorId?: string;
  moderationStatus?: 'official' | 'draft' | 'validated' | 'pending_review' | 'approved';
}

export interface DynamicHazardState {
  id: string;
  phase: 'open' | 'warning' | 'closed';
  progress: number;
  blocking: boolean;
  bounds: AABB;
}

export interface DynamicBox {
  primitive: CollisionPrimitive;
  center: Vec3;
  bounds: AABB;
  velocity: Vec3;
}

export function computeCourseChecksum(manifest: Omit<CourseManifest, 'checksum'>): string {
  const canonical = JSON.stringify({
    mapId: manifest.mapId,
    version: manifest.version,
    rulesVersion: manifest.rulesVersion,
    bounds: manifest.bounds,
    killY: manifest.killY,
    spawnPoints: manifest.spawnPoints,
    collision: manifest.collision.map((c) => ({
      id: c.id,
      kind: c.kind,
      p: c.position,
      s: c.size,
      ra: c.rampAxis ?? null,
      m: c.moving ?? null,
      role: c.role,
    })),
    checkpoints: manifest.checkpoints.map((cp) => ({
      id: cp.id,
      order: cp.order,
      t: cp.trigger,
      r: cp.respawnPoint,
    })),
    hazards: manifest.hazards.map((h) => ({
      id: h.id,
      p: h.position,
      s: h.size,
      per: h.periodTicks,
      cd: h.closedDurationTicks,
      po: h.phaseOffset,
    })),
    finishTrigger: manifest.finishTrigger,
  });

  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function withChecksum(manifest: Omit<CourseManifest, 'checksum'>): CourseManifest {
  return {
    ...manifest,
    checksum: computeCourseChecksum(manifest),
  };
}

export function getMovingOffset(primitive: CollisionPrimitive, serverTick: number): Vec3 {
  if (!primitive.moving) return { x: 0, y: 0, z: 0 };
  const { axis, amplitude, periodTicks, phaseOffset } = primitive.moving;
  const omega = (Math.PI * 2) / Math.max(1, periodTicks);
  const delta = Math.sin(serverTick * omega + phaseOffset) * amplitude;
  return {
    x: axis === 'x' ? delta : 0,
    y: axis === 'y' ? delta : 0,
    z: axis === 'z' ? delta : 0,
  };
}

export function getMovingVelocity(
  primitive: CollisionPrimitive,
  serverTick: number,
  tickRateHz: number
): Vec3 {
  if (!primitive.moving) return { x: 0, y: 0, z: 0 };
  const { axis, amplitude, periodTicks, phaseOffset } = primitive.moving;
  const omega = (Math.PI * 2) / Math.max(1, periodTicks);
  const speed = Math.cos(serverTick * omega + phaseOffset) * amplitude * omega * tickRateHz;
  return {
    x: axis === 'x' ? speed : 0,
    y: axis === 'y' ? speed : 0,
    z: axis === 'z' ? speed : 0,
  };
}

export function getDynamicBox(
  primitive: CollisionPrimitive,
  serverTick: number,
  tickRateHz = 30
): DynamicBox {
  const offset = getMovingOffset(primitive, serverTick);
  const center: Vec3 = {
    x: primitive.position.x + offset.x,
    y: primitive.position.y + offset.y,
    z: primitive.position.z + offset.z,
  };
  const hx = primitive.size.x * 0.5;
  const hy = primitive.size.y * 0.5;
  const hz = primitive.size.z * 0.5;
  return {
    primitive,
    center,
    bounds: {
      min: { x: center.x - hx, y: center.y - hy, z: center.z - hz },
      max: { x: center.x + hx, y: center.y + hy, z: center.z + hz },
    },
    velocity: getMovingVelocity(primitive, serverTick, tickRateHz),
  };
}

export function evaluateHazardState(hazard: HazardGateDef, serverTick: number): DynamicHazardState {
  const period = Math.max(1, hazard.periodTicks);
  const cycleTick = ((serverTick + hazard.phaseOffset) % period + period) % period;
  const closedEnd = hazard.closedDurationTicks;
  const warnStart = Math.max(0, period - hazard.warningDurationTicks);

  let phase: DynamicHazardState['phase'] = 'open';
  let progress = 0;

  if (cycleTick < closedEnd) {
    phase = 'closed';
    progress = 1;
  } else if (cycleTick >= warnStart) {
    phase = 'warning';
    progress = (cycleTick - warnStart) / Math.max(1, hazard.warningDurationTicks);
  }

  const hx = hazard.size.x * 0.5;
  const hy = hazard.size.y * 0.5;
  const hz = hazard.size.z * 0.5;

  return {
    id: hazard.id,
    phase,
    progress,
    blocking: phase === 'closed',
    bounds: {
      min: { x: hazard.position.x - hx, y: hazard.position.y - hy, z: hazard.position.z - hz },
      max: { x: hazard.position.x + hx, y: hazard.position.y + hy, z: hazard.position.z + hz },
    },
  };
}

export function isPointInTrigger(point: Vec3, trigger: TriggerVolume): boolean {
  const hx = trigger.size.x * 0.5;
  const hy = trigger.size.y * 0.5;
  const hz = trigger.size.z * 0.5;
  return (
    point.x >= trigger.position.x - hx &&
    point.x <= trigger.position.x + hx &&
    point.y >= trigger.position.y - hy &&
    point.y <= trigger.position.y + hy &&
    point.z >= trigger.position.z - hz &&
    point.z <= trigger.position.z + hz
  );
}

export interface CourseValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export const CourseManifestSchema = z.object({
  mapId: z.string().min(2).max(64).regex(/^[a-z0-9_-]+$/),
  version: z.number().int().min(1).max(1000),
  title: z.string().min(2).max(60),
  subtitle: z.string().max(160),
  category: z.enum(['rift_run', 'plaza', 'circuit', 'unknown']).optional(),
  difficulty: z.enum(['Intro', 'Standard', 'Technical', 'Master']).optional(),
  theme: z.enum([
    'plaza_daylight',
    'heights_first_light',
    'daily_skyway',
    'terracotta_canopy',
    'azure_spire',
    'circuit_solaris',
    'circuit_harbor',
    'unknown_sanctuary',
  ]),
  rulesVersion: z.string().min(1).max(16),
  timeLimitMs: z.number().int().min(15000).max(600000),
  lapsTotal: z.number().int().min(1).max(10).optional(),
  bounds: z.object({ min: Vec3Schema, max: Vec3Schema }),
  killY: z.number().finite(),
  spawnPoints: z.array(Vec3Schema).min(1).max(16),
  spawnYaw: z.number().finite(),
  collision: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        kind: z.enum(['box', 'ramp', 'pillar', 'decor']),
        position: Vec3Schema,
        size: z.object({
          x: z.number().positive().max(240),
          y: z.number().positive().max(120),
          z: z.number().positive().max(240),
        }),
        rotationY: z.number().finite().optional(),
        role: z.enum([
          'deck',
          'safe',
          'shortcut',
          'trim',
          'wall',
          'apron',
          'plaza_stone',
          'plaza_accent',
          'wallrun',
          'boost',
          'decor_tree',
          'decor_arch',
          'bridge_coop',
          'road',
          'curb',
        ]),
        rampAxis: z.enum(['+z', '-z', '+x', '-x']).optional(),
        requiresSwitchId: z.string().max(64).optional(),
        boostPower: z.number().positive().max(30).optional(),
        moving: z
          .object({
            axis: z.enum(['x', 'y', 'z']),
            amplitude: z.number().positive().max(30),
            periodTicks: z.number().int().min(30).max(600),
            phaseOffset: z.number().finite(),
          })
          .optional(),
      })
    )
    .min(1)
    .max(300),
  checkpoints: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        order: z.number().int().min(1).max(20),
        label: z.string().min(1).max(40),
        trigger: z.object({ id: z.string().min(1), position: Vec3Schema, size: Vec3Schema }),
        respawnPoint: Vec3Schema,
        respawnYaw: z.number().finite(),
      })
    )
    .max(20),
  routeGraph: z
    .array(
      z.object({
        id: z.string().min(1),
        nextIds: z.array(z.string()),
        required: z.boolean(),
      })
    )
    .max(50),
  hazards: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        label: z.string().min(1).max(40),
        type: z.enum(['timing_gate', 'pulse_barrier']),
        position: Vec3Schema,
        size: Vec3Schema,
        periodTicks: z.number().int().min(45).max(600),
        closedDurationTicks: z.number().int().min(10).max(300),
        warningDurationTicks: z.number().int().min(10).max(120),
        phaseOffset: z.number().finite(),
      })
    )
    .max(24),
  finishTrigger: z.object({ id: z.string().min(1), position: Vec3Schema, size: Vec3Schema }).nullable(),
  checksum: z.string().min(8).max(32),
});

export function validateCourseManifest(
  manifest: CourseManifest,
  options: { requireFinish?: boolean; skipChecksum?: boolean } = {}
): CourseValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = CourseManifestSchema.safeParse(manifest);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`Schema: ${issue.path.join('.')} - ${issue.message}`);
    }
    return { valid: false, errors, warnings };
  }

  if (!options.skipChecksum) {
    const { checksum, ...rest } = manifest;
    const expected = computeCourseChecksum(rest);
    if (checksum !== expected) {
      errors.push(`Checksum mismatch: expected ${expected}, received ${checksum}`);
    }
  }

  const seenIds = new Set<string>();
  for (const col of manifest.collision) {
    if (seenIds.has(col.id)) errors.push(`Duplicate collision ID: ${col.id}`);
    seenIds.add(col.id);
    if (
      col.position.x < manifest.bounds.min.x ||
      col.position.x > manifest.bounds.max.x ||
      col.position.z < manifest.bounds.min.z ||
      col.position.z > manifest.bounds.max.z
    ) {
      warnings.push(`Primitive ${col.id} extends near or outside bounds.`);
    }
  }

  for (let i = 0; i < manifest.spawnPoints.length; i++) {
    const sp = manifest.spawnPoints[i];
    if (sp.y <= manifest.killY) errors.push(`Spawn point ${i} is below kill plane Y=${manifest.killY}.`);
    if (
      sp.x < manifest.bounds.min.x ||
      sp.x > manifest.bounds.max.x ||
      sp.z < manifest.bounds.min.z ||
      sp.z > manifest.bounds.max.z
    ) {
      errors.push(`Spawn point ${i} is outside world bounds.`);
    }
  }

  const sortedCps = [...manifest.checkpoints].sort((a, b) => a.order - b.order);
  for (let i = 0; i < sortedCps.length; i++) {
    if (sortedCps[i].order !== i + 1) {
      errors.push(`Checkpoints must be sequentially ordered starting at 1 (found ${sortedCps[i].order}).`);
    }
    if (sortedCps[i].respawnPoint.y <= manifest.killY) {
      errors.push(`Checkpoint ${sortedCps[i].id} respawn is below kill plane.`);
    }
  }

  if (options.requireFinish !== false && !manifest.finishTrigger) {
    errors.push('Course requires a finish trigger volume.');
  }

  if (manifest.routeGraph.length > 0) {
    const adjacency = new Map<string, string[]>();
    for (const node of manifest.routeGraph) adjacency.set(node.id, node.nextIds);
    const visited = new Set<string>();
    const queue = ['start'];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (visited.has(current)) continue;
      visited.add(current);
      for (const next of adjacency.get(current) ?? []) {
        if (!visited.has(next)) queue.push(next);
      }
    }
    for (const node of manifest.routeGraph) {
      if (node.required && !visited.has(node.id)) {
        errors.push(`Required route node "${node.id}" is unreachable from start.`);
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}
