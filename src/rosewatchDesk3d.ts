import * as THREE from 'three';
import { KeyboardAndMouse3D } from './keyboard3d';
import type { KeyboardLayoutId, KeySpec } from './keyboardLayout';
import type { KeyboardOrientation } from './catEngine';
import type { PadPoint } from './trackpad';

type Point = { x: number; y: number };

/** The stock KuroCat hardware with a camera framed for standing 2D characters (Rosewatch & Nailong). */
export class RosewatchDesk3D {
  private readonly renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  private readonly scene = new THREE.Scene();
  private readonly gear = new KeyboardAndMouse3D(this.scene);
  private readonly camera = new THREE.PerspectiveCamera(22, 1, 0.1, 100);
  private readonly raycaster = new THREE.Raycaster();
  private readonly cursorNdc = new THREE.Vector2();
  private readonly sizeScratch = new THREE.Vector2();
  private readonly presented = new Set<string>();
  private width = 420;
  private height = 440;
  private frame = '';
  private trackpadEnabled = false;
  private contextLost = false;
  private disposed = false;

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
  };

  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.frame = '';
  };

  constructor() {
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    this.renderer.setClearColor(0, 0);
    this.gear.setStyle('3d');
    this.gear.setAccentColors('#8abaff', '#f5ae62');
    this.configure('65', 'cat', 420, 440, false);
  }

  /** Returns the shared offscreen WebGLRenderer when healthy, or null if lost/disposed. */
  public getSharedRenderer(): THREE.WebGLRenderer | null {
    return !this.disposed && !this.contextLost ? this.renderer : null;
  }

  /** Reports whether the underlying WebGL context is lost or already disposed. */
  public isContextLost(): boolean {
    return this.contextLost || this.disposed;
  }

  /** Returns the current logical CSS pixel dimensions of the desk viewport. */
  public getLogicalSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  public setAccentColors(primary: string, secondary: string): void {
    this.gear.setAccentColors(primary, secondary);
  }

  public setTrackpad(enabled: boolean): void {
    this.trackpadEnabled = enabled;
    this.gear.setTrackpad(enabled);
  }

  public setContacts(points: readonly PadPoint[]): void {
    if (!this.trackpadEnabled) return;
    this.gear.setContacts(points);
  }

  public configure(
    layout: KeyboardLayoutId,
    orientation: KeyboardOrientation,
    width: number,
    height: number,
    white = false,
    deskY?: number,
  ): void {
    if (this.disposed) return;
    const macWhite = white && layout === 'macbook';
    const targetY = deskY ?? (layout === '108' ? 232 : 224);
    const frame = `${layout}/${orientation}/${width}/${height}/${macWhite ? 1 : 0}/${targetY}`;
    if (frame === this.frame) return;
    this.frame = frame;
    this.width = width;
    this.height = height;
    this.gear.rebuildBoard(layout, orientation, macWhite);
    this.gear.setMouseClearance(layout === '108' ? 0.075 : layout === 'macbook' ? 0.065 : 0.08);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const focalPixels = height / (2 * Math.tan((11 * Math.PI) / 180));
    const pixelsWide = layout === '108' ? 132 : layout === 'macbook' ? 136 : 130;
    const distance = (focalPixels * this.gear.getBoardWidth()) / pixelsWide;
    const elevation = (35 * Math.PI) / 180;
    // In cat orientation the number pad sits on the left. Center the letter keys for both shoulders.
    const centerOffset =
      layout === '108'
        ? 0.26 - (orientation === 'cat' ? (11 * distance) / focalPixels : 0)
        : layout === 'macbook'
          ? 0.27
          : 0.29;
    const target = new THREE.Vector3(
      this.gear.boardGroup.position.x - centerOffset,
      0.1 + ((height / 2 - targetY) * distance) / focalPixels,
      this.gear.boardGroup.position.z,
    );
    this.camera.position
      .copy(target)
      .add(new THREE.Vector3(0.02, Math.sin(elevation) * distance, Math.cos(elevation) * distance));
    this.camera.lookAt(target);
    this.camera.updateMatrixWorld();
    this.gear.update(0, false, false, 0, 0);
  }

  public update(
    dt: number,
    keys: readonly string[],
    left: boolean,
    right: boolean,
    pointerX: number,
    pointerY: number,
    hop: number,
    privacy: boolean,
  ): void {
    for (const key of this.presented) if (!keys.includes(key)) this.gear.setKeyDown(key, false);
    this.presented.clear();
    for (const key of keys) {
      this.presented.add(key);
      this.gear.setKeyDown(key, !privacy);
    }
    this.gear.setMouseNormalized(pointerX, pointerY);
    this.gear.update(dt, left && !privacy, right && !privacy, hop * -0.009, privacy ? 1 : 0);
  }

  private project(world: THREE.Vector3): Point {
    world.project(this.camera);
    return { x: ((world.x + 1) * this.width) / 2, y: ((1 - world.y) * this.height) / 2 };
  }

  public readonly keyPoint = (id: string): Point => this.project(this.gear.keyTopWorld(id));

  public hitTestKey(x: number, y: number): KeySpec | null {
    this.raycaster.setFromCamera(
      this.cursorNdc.set((x * 2) / this.width - 1, 1 - (y * 2) / this.height),
      this.camera,
    );
    return this.gear.hitTestKey(this.raycaster);
  }

  public mousePoint(button: 'left' | 'right'): Point {
    return this.project(this.trackpadEnabled ? this.gear.mouseTopWorld() : this.gear.mouseButtonWorld(button));
  }

  public hardwareOutline(): { keyboardFace: Point[]; mouseFace: Point[]; keyboard: Point[]; mouse: Point[] } {
    const { width, depth, deckY } = this.gear.getBoardDimensions();
    const board = this.gear.boardGroup;
    const deck = (x: number, y: number, z: number) => this.project(board.localToWorld(new THREE.Vector3(x, y, z)));
    const mouse = (x: number, y: number, z: number) => this.project(this.gear.mouseShellWorld(x, y, z));
    const left = -width / 2 + 0.032;
    const right = width / 2 - 0.032;
    const front = depth / 2 - 0.006;
    const keyboardFace = [
      deck(left, deckY + 0.014, front),
      deck(right, deckY + 0.014, front),
      deck(right, -0.012, front),
      deck(left, -0.012, front),
    ];
    const mouseFace: Point[] = [];
    const mouseOutline: Point[] = [];
    if (this.trackpadEnabled) {
      // Approximate Magic Trackpad slab envelope next to the left edge of the MacBook keyboard
      const padRight = -width / 2 - 0.05;
      const padLeft = padRight - 0.62;
      const padBack = -depth * 0.36;
      const padFront = depth * 0.48;
      mouseFace.push(
        deck(padLeft, 0.04, padFront),
        deck(padRight, 0.04, padFront),
        deck(padRight, -0.01, padFront),
        deck(padLeft, -0.01, padFront),
      );
      mouseOutline.push(
        deck(padLeft, 0.04, padBack),
        deck(padRight, 0.04, padBack),
        deck(padRight, 0.0, padFront),
        deck(padLeft, 0.0, padFront),
      );
    } else {
      for (let j = 0; j <= 16; j++) {
        const a = -Math.PI / 2 + (Math.PI * j) / 16;
        mouseFace.push(mouse(Math.sin(a) * 0.154, 0.028 + 0.017 * Math.cos(a), Math.cos(a) * 0.207));
      }
      for (let j = 16; j >= 0; j--) {
        const a = -Math.PI / 2 + (Math.PI * j) / 16;
        mouseFace.push(mouse(Math.sin(a) * 0.154, -0.006, Math.cos(a) * 0.221));
      }
      for (let j = 0; j < 24; j++) {
        const a = (Math.PI * j) / 12;
        mouseOutline.push(mouse(Math.sin(a) * 0.171, 0.04, Math.cos(a) * 0.229));
      }
    }
    const keyboard = [
      deck(-width / 2, deckY, -depth / 2),
      deck(width / 2, deckY, -depth / 2),
      deck(width / 2, 0, front),
      deck(-width / 2, 0, front),
    ];
    return { keyboardFace, mouseFace, keyboard, mouse: mouseOutline };
  }

  public covers(x: number, y: number): boolean {
    const { keyboard, mouse } = this.hardwareOutline();
    const inside = (outline: Point[]) => {
      let hit = false;
      for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
        const a = outline[i];
        const b = outline[j];
        if (a.y > y !== b.y > y && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)) hit = !hit;
      }
      return hit;
    };
    return inside(keyboard) || inside(mouse);
  }

  public clipHardwareFronts(ctx: CanvasRenderingContext2D, yShift: number): void {
    const { keyboardFace, mouseFace } = this.hardwareOutline();
    const clip = new Path2D();
    clip.rect(-this.width, -this.height, this.width * 3, this.height * 3);
    for (const face of [keyboardFace, mouseFace]) {
      if (!face.length) continue;
      clip.moveTo(face[0].x, face[0].y + yShift);
      for (const p of face.slice(1)) clip.lineTo(p.x, p.y + yShift);
      clip.closePath();
    }
    ctx.clip(clip, 'evenodd');
  }

  public draw(ctx: CanvasRenderingContext2D): void {
    if (this.contextLost || this.disposed || this.width <= 0 || this.height <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    if (this.renderer.getPixelRatio() !== dpr) this.renderer.setPixelRatio(dpr);
    const canvas = this.renderer.domElement;
    this.renderer.getSize(this.sizeScratch);
    if (
      this.sizeScratch.x !== this.width ||
      this.sizeScratch.y !== this.height ||
      canvas.width !== Math.floor(this.width * dpr) ||
      canvas.height !== Math.floor(this.height * dpr)
    ) {
      this.renderer.setSize(this.width, this.height, false);
    }
    if (this.renderer.getRenderTarget() !== null) this.renderer.setRenderTarget(null);
    this.renderer.setViewport(0, 0, this.width, this.height);
    this.renderer.setScissorTest(false);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = true;
    this.renderer.render(this.scene, this.camera);
    if (canvas.width > 0 && canvas.height > 0) ctx.drawImage(canvas, 0, 0, this.width, this.height);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.gear.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    try {
      this.renderer.forceContextLoss();
    } catch {}
  }
}
