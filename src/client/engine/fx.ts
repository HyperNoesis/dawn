import { Color3 } from '@babylonjs/core/Maths/math.color';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { Scene } from '@babylonjs/core/scene';

export type BurstKind = 'dust' | 'spark' | 'confetti';

interface Bit { mesh: Mesh; vx: number; vy: number; vz: number; life: number; max: number; size: number; gravity: number }

const PALETTE: Record<BurstKind, string[]> = {
  dust: ['#efe6d2'],
  spark: ['#55e0d8', '#e9b44c'],
  confetti: ['#e9b44c', '#1ea8a8', '#e76f51', '#f4f1de'],
};
const POOL = 140;

/** Small pooled particle bursts. The pool is fixed, so effects can never pile up on slow phones. */
export class DistrictFx {
  private bits: Bit[] = [];
  private next = 0;
  private mats = new Map<string, StandardMaterial>();

  constructor(private scene: Scene) {}

  private material(color: string): StandardMaterial {
    let mat = this.mats.get(color);
    if (!mat) {
      mat = new StandardMaterial(`fx_${color}`, this.scene);
      mat.emissiveColor = Color3.FromHexString(color);
      mat.disableLighting = true;
      this.mats.set(color, mat);
    }
    return mat;
  }

  burst(kind: BurstKind, x: number, y: number, z: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const slot = this.next;
      this.next = (this.next + 1) % POOL;
      let bit = this.bits[slot];
      if (!bit) {
        const mesh = MeshBuilder.CreateBox(`fx_bit_${slot}`, { size: 1 }, this.scene);
        mesh.isPickable = false;
        bit = this.bits[slot] = { mesh, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.1, gravity: 0 };
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = kind === 'confetti' ? 1 + Math.random() * 4 : 0.6 + Math.random() * 1.8;
      bit.vx = Math.cos(angle) * speed;
      bit.vz = Math.sin(angle) * speed;
      bit.vy = kind === 'confetti' ? 4 + Math.random() * 5 : kind === 'spark' ? Math.random() * 1.5 : 0.4 + Math.random();
      bit.gravity = kind === 'confetti' ? -9 : kind === 'dust' ? -1.5 : -3;
      bit.max = bit.life = kind === 'confetti' ? 1.6 : 0.45 + Math.random() * 0.25;
      bit.size = kind === 'dust' ? 0.16 : 0.11;
      const colors = PALETTE[kind];
      bit.mesh.material = this.material(colors[i % colors.length]);
      bit.mesh.position.set(x, y, z);
      bit.mesh.setEnabled(true);
    }
  }

  update(dt: number): void {
    for (const bit of this.bits) {
      if (!bit || bit.life <= 0) continue;
      bit.life -= dt;
      if (bit.life <= 0) {
        bit.mesh.setEnabled(false);
        continue;
      }
      bit.vy += bit.gravity * dt;
      bit.mesh.position.x += bit.vx * dt;
      bit.mesh.position.y += bit.vy * dt;
      bit.mesh.position.z += bit.vz * dt;
      bit.mesh.rotation.x += dt * 5;
      bit.mesh.rotation.y += dt * 3;
      bit.mesh.scaling.setAll(bit.size * Math.min(1, (bit.life / bit.max) * 2));
    }
  }
}
