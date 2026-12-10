import * as THREE from 'three';

/**
 * Self-lit procedural 3D wearable Starlight Orbit companion aura (<260 triangles, zero textures, zero lights).
 * Uses MeshBasicMaterial so it stays luminous inside KuroCatEngine3D's lightless scene, and depthTest:true
 * so orbiting star gems naturally occlude behind the character's head/hair on the rear arc!
 */
export interface StarOrbit3DStyle {
  tier: 1 | 2 | 3 | 4;
  primary: string;
  secondary: string;
  glow: string;
}

export class StarOrbit3D {
  readonly group: THREE.Group;
  private readonly ringGeo: THREE.TorusGeometry;
  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly ringMesh: THREE.Mesh;
  private readonly pulseRingGeo: THREE.TorusGeometry;
  private readonly pulseRingMat: THREE.MeshBasicMaterial;
  private readonly pulseRingMesh: THREE.Mesh;
  private readonly gemGeo: THREE.OctahedronGeometry;
  private readonly haloGeo: THREE.SphereGeometry;
  private readonly primaryMat: THREE.MeshBasicMaterial;
  private readonly secondaryMat: THREE.MeshBasicMaterial;
  private readonly goldMat: THREE.MeshBasicMaterial;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly satellites: Array<{ pivot: THREE.Group; gem: THREE.Mesh; halo: THREE.Mesh }> = [];
  private readonly zenithGroup: THREE.Group;
  private readonly zenithGem: THREE.Mesh;
  private tier: 1 | 2 | 3 | 4 = 1;
  private orbitRadius = 0.66;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'PachinkoStarOrbit3D';
    this.group.visible = false;

    this.ringGeo = new THREE.TorusGeometry(1, 0.014, 6, 36);
    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      depthTest: true,
    });
    this.ringMesh = new THREE.Mesh(this.ringGeo, this.ringMat);
    this.ringMesh.rotation.x = Math.PI * 0.5;
    this.ringMesh.renderOrder = 3;
    this.group.add(this.ringMesh);

    this.pulseRingGeo = new THREE.TorusGeometry(1, 0.018, 6, 32);
    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: true,
    });
    this.pulseRingMesh = new THREE.Mesh(this.pulseRingGeo, this.pulseRingMat);
    this.pulseRingMesh.rotation.x = Math.PI * 0.5;
    this.pulseRingMesh.visible = false;
    this.pulseRingMesh.renderOrder = 3;
    this.group.add(this.pulseRingMesh);

    this.gemGeo = new THREE.OctahedronGeometry(0.056, 0);
    this.haloGeo = new THREE.SphereGeometry(0.095, 8, 6);
    this.primaryMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      depthTest: true,
    });
    this.secondaryMat = new THREE.MeshBasicMaterial({
      color: 0xc4b5fd,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      depthTest: true,
    });
    this.goldMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      depthTest: true,
    });
    this.glowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      depthTest: true,
    });

    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      const gem = new THREE.Mesh(this.gemGeo, i % 2 === 0 ? this.primaryMat : this.secondaryMat);
      gem.scale.set(0.95, 1.35, 0.95);
      gem.renderOrder = 4;
      const halo = new THREE.Mesh(this.haloGeo, this.glowMat);
      halo.renderOrder = 3;
      pivot.add(halo);
      pivot.add(gem);
      this.group.add(pivot);
      this.satellites.push({ pivot, gem, halo });
    }

    this.zenithGroup = new THREE.Group();
    this.zenithGem = new THREE.Mesh(this.gemGeo, this.goldMat);
    this.zenithGem.scale.set(1.25, 1.65, 1.25);
    this.zenithGem.renderOrder = 4;
    const zenithHalo = new THREE.Mesh(this.haloGeo, this.glowMat);
    zenithHalo.scale.setScalar(1.3);
    zenithHalo.renderOrder = 3;
    this.zenithGroup.add(zenithHalo);
    this.zenithGroup.add(this.zenithGem);
    this.group.add(this.zenithGroup);
  }

  setStyle(style: StarOrbit3DStyle): void {
    this.tier = style.tier;
    this.primaryMat.color.set(style.primary);
    this.secondaryMat.color.set(style.secondary);
    this.ringMat.color.set(style.primary);
    this.glowMat.color.set(style.glow);
    this.ringMesh.visible = style.tier >= 2;
    this.zenithGroup.visible = style.tier >= 3;
    for (let i = 0; i < this.satellites.length; i++) {
      this.satellites[i].pivot.visible = i < style.tier;
    }
  }

  setOrbitRadius(radius: number): void {
    this.orbitRadius = Math.max(0.46, Math.min(1.15, radius));
    this.ringMesh.scale.set(this.orbitRadius, this.orbitRadius, 1);
  }

  update(phase: number, pulse: number): void {
    if (!this.group.visible) return;
    const p = Math.max(0, Math.min(1, pulse));
    const r = this.orbitRadius;
    const count = this.tier;

    this.ringMesh.rotation.z = phase * 0.25;
    this.ringMat.opacity = (this.tier >= 4 ? 0.48 : 0.34) + p * 0.28;
    this.glowMat.opacity = 0.2 + p * 0.24;

    for (let i = 0; i < this.satellites.length; i++) {
      const sat = this.satellites[i];
      if (!sat.pivot.visible) continue;
      const a = phase + (i * Math.PI * 2) / Math.max(1, count);
      sat.pivot.position.set(Math.cos(a) * r, Math.sin(a * 2 + i) * 0.045, Math.sin(a) * r * 0.72);
      sat.gem.rotation.y = phase * 2.2 + i;
      sat.gem.rotation.z = Math.sin(phase + i) * 0.35;
      const s = 1 + p * 0.3;
      sat.pivot.scale.setScalar(s);
    }

    if (this.zenithGroup.visible) {
      this.zenithGroup.position.set(0, 0.2 + Math.sin(phase * 2.1) * 0.035, 0);
      this.zenithGem.rotation.y = -phase * 1.6;
      this.zenithGroup.scale.setScalar(1 + p * 0.25);
    }

    if (this.tier >= 4 && p > 0.08) {
      this.pulseRingMesh.visible = true;
      const expand = r * (1 + (1 - p) * 0.28);
      this.pulseRingMesh.scale.set(expand, expand, 1);
      this.pulseRingMat.opacity = p * 0.55;
    } else {
      this.pulseRingMesh.visible = false;
    }
  }

  dispose(): void {
    this.ringGeo.dispose();
    this.ringMat.dispose();
    this.pulseRingGeo.dispose();
    this.pulseRingMat.dispose();
    this.gemGeo.dispose();
    this.haloGeo.dispose();
    this.primaryMat.dispose();
    this.secondaryMat.dispose();
    this.goldMat.dispose();
    this.glowMat.dispose();
  }
}
