import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LISTINGS, fmtMoney } from './data.js';

const GRID = 9;          // 9x9 lots
const SPACING = 16;      // units between lot centres
const HALF = Math.floor(GRID / 2);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function mulberry32(seed) {
  return function () {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- generated textures ---------- */
const texCache = new Map();

function buildingTextures(rx, ry) {
  const key = `${rx}_${ry}`;
  if (texCache.has(key)) return texCache.get(key);

  const S = 128;
  const cCol = document.createElement('canvas');
  const cEmi = document.createElement('canvas');
  cCol.width = cCol.height = cEmi.width = cEmi.height = S;
  const c1 = cCol.getContext('2d');
  const c2 = cEmi.getContext('2d');

  c1.fillStyle = '#2a3444';
  c1.fillRect(0, 0, S, S);
  c2.fillStyle = '#000000';
  c2.fillRect(0, 0, S, S);

  const cols = 5;
  const rows = 5;
  const pad = 3;
  const w = (S - pad * (cols + 1)) / cols;
  const h = (S - pad * (rows + 1)) / rows;

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const x = pad + i * (w + pad);
      const y = pad + j * (h + pad);
      const lit = Math.random() < 0.62;
      c1.fillStyle = lit ? '#6b829f' : '#1d2531';
      c1.fillRect(x, y, w, h);
      c2.fillStyle = lit ? '#ffd9a6' : '#120d07';
      c2.fillRect(x, y, w, h);
    }
  }

  const map = new THREE.CanvasTexture(cCol);
  const emis = new THREE.CanvasTexture(cEmi);
  for (const t of [map, emis]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    t.anisotropy = 4;
    t.colorSpace = THREE.SRGBColorSpace;
  }
  const out = { map, emis };
  texCache.set(key, out);
  return out;
}

function groundTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#080b11';
  ctx.fillRect(0, 0, S, S);

  // lot pad
  const pad = 30;
  ctx.fillStyle = '#111823';
  ctx.beginPath();
  ctx.roundRect(pad, pad, S - pad * 2, S - pad * 2, 6);
  ctx.fill();

  // kerb highlight
  ctx.strokeStyle = 'rgba(90,130,180,0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // road dashes
  ctx.strokeStyle = 'rgba(120,160,210,0.16)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 14]);
  ctx.beginPath();
  ctx.moveTo(0, S / 2);
  ctx.lineTo(S, S / 2);
  ctx.moveTo(S / 2, 0);
  ctx.lineTo(S / 2, S);
  ctx.stroke();

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 14);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function labelSprite(title, sub, accent) {
  const W = 512;
  const H = 160;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = 'rgba(8,12,18,0.86)';
  ctx.beginPath();
  ctx.roundRect(6, 6, W - 12, H - 12, 22);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.fillRect(30, 40, 6, 80);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 46px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(title, 58, 78);

  ctx.fillStyle = 'rgba(200,220,240,0.72)';
  ctx.font = '400 30px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.fillText(sub, 58, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  return sprite;
}

/* ---------- scene ---------- */
export class CityScene {
  constructor(container, onSelect) {
    this.container = container;
    this.onSelect = onSelect;
    this.clock = new THREE.Clock();
    this.night = 0;
    this.nightTarget = 0;
    this.autoRotate = true;
    this.lastInteract = performance.now();
    this.hovered = null;
    this.selectedId = null;
    this.flight = null;
    this.buildings = new Map();
    this.pickables = [];
    this.animated = [];
    this.windowMats = [];
    this.pins = [];
    this.rings = [];
    this.uiRects = [];

    this.initRenderer();
    this.initScene();
    this.buildWorld();
    this.bindEvents();
    this.measureUI();
    setTimeout(() => this.measureUI(), 1200);
    window.addEventListener('load', () => this.measureUI());
    this.animate();
  }

  initRenderer() {
    // ?lowfx=1 → lighter render path for weak GPUs / software rendering
    this.lowfx = new URLSearchParams(location.search).has('lowfx');
    const r = new THREE.WebGLRenderer({
      antialias: !this.lowfx,
      powerPreference: 'high-performance',
    });
    r.setPixelRatio(this.lowfx ? 1 : Math.min(window.devicePixelRatio, 2));
    r.setSize(this.container.clientWidth, this.container.clientHeight);
    r.shadowMap.enabled = !this.lowfx;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    this.container.appendChild(r.domElement);
    this.renderer = r;
  }

  initScene() {
    const s = new THREE.Scene();
    s.background = new THREE.Color(0x060a12);
    s.fog = new THREE.FogExp2(0x060a12, 0.0055);
    this.scene = s;

    const cam = new THREE.PerspectiveCamera(
      48,
      this.container.clientWidth / this.container.clientHeight,
      0.5,
      1200
    );
    cam.position.set(92, 74, 96);
    this.camera = cam;

    const controls = new OrbitControls(cam, this.renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.set(0, 10, 0);
    controls.minDistance = 26;
    controls.maxDistance = 240;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.autoRotateSpeed = 0.35;
    this.controls = controls;

    this.hemi = new THREE.HemisphereLight(0x9fc4ff, 0x0a0e14, 0.85);
    s.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0x304a6b, 0.45);
    s.add(this.ambient);

    const sun = new THREE.DirectionalLight(0xffe6c4, 2.1);
    sun.position.set(70, 110, 55);
    sun.castShadow = !this.lowfx;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -130;
    sun.shadow.camera.right = 130;
    sun.shadow.camera.top = 130;
    sun.shadow.camera.bottom = -130;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 320;
    sun.shadow.bias = -0.0008;
    s.add(sun);
    this.sun = sun;

    const rim = new THREE.DirectionalLight(0x4cc9f0, 0.7);
    rim.position.set(-80, 45, -70);
    s.add(rim);
    this.rim = rim;

    // stars
    const count = 700;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 360 + Math.random() * 260;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) + 40;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xbfd8ff,
      size: 1.6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.stars = new THREE.Points(g, this.starMat);
    s.add(this.stars);
  }

  buildWorld() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(224, 224),
      new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.92, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // soft outer glow plane under the city
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(150, 64),
      new THREE.MeshBasicMaterial({ color: 0x0d2033, transparent: true, opacity: 0.5 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -0.05;
    this.scene.add(disc);

    const rnd = mulberry32(20261201);
    const featured = new Map(LISTINGS.map((l) => [l.lot.join(','), l]));

    for (let i = -HALF; i <= HALF; i++) {
      for (let j = -HALF; j <= HALF; j++) {
        const key = `${i},${j}`;
        const x = i * SPACING;
        const z = j * SPACING;
        const dist = Math.hypot(i, j);
        const listing = featured.get(key);

        if (listing) {
          this.addBuilding(listing, x, z, true, rnd);
          continue;
        }

        // central plaza
        if (i === 0 && j === 0) {
          this.addPlaza(x, z);
          continue;
        }
        if (dist > 5.2 && rnd() < 0.35) continue; // outer gaps
        if (rnd() < 0.1) continue;                 // occasional empty lot

        const w = 5 + rnd() * 3.4;
        const d = 5 + rnd() * 3.4;
        const h = 4 + Math.pow(rnd(), 1.7) * (34 - dist * 2.2);
        this.addGeneric(x, z, w, Math.max(4, h), d, rnd, dist);
      }
    }
  }

  addGeneric(x, z, w, h, d, rnd, dist) {
    const rx = clamp(Math.round(w / 2.4), 2, 4);
    const ry = clamp(Math.round(h / 4), 2, 12);
    const { map, emis } = buildingTextures(rx, ry);

    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: emis,
      emissive: 0xffc98a,
      emissiveIntensity: 0.12,
      roughness: 0.7,
      metalness: 0.25,
      color: 0xdfe8f5,
    });
    this.windowMats.push({ mat, base: 0.12, peak: 1.5 });

    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(geo, [mat, mat, this.roofMat(), this.roofMat(), mat, mat]);
    mesh.position.set(x, 0, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.baseY = 0;
    this.scene.add(mesh);

    // staggered growth intro
    this.animated.push({
      obj: mesh,
      delay: dist * 0.07 + Math.random() * 0.25,
      dur: 0.85,
      from: 0.001,
      to: 1,
      prop: 'scaleY',
    });
    mesh.scale.y = 0.001;
  }

  roofMat() {
    if (!this._roof) {
      this._roof = new THREE.MeshStandardMaterial({ color: 0x141c27, roughness: 0.95, metalness: 0.1 });
    }
    return this._roof;
  }

  addPlaza(x, z) {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 5.6, 0.4, 40),
      new THREE.MeshStandardMaterial({ color: 0x14202e, roughness: 0.9 })
    );
    pad.position.set(x, 0.2, z);
    pad.receiveShadow = true;
    this.scene.add(pad);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.6, 0.09, 8, 80),
      new THREE.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: 0.55 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.45, z);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, spin: 0.35, pulse: true, baseScale: 1 });

    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 7, 4),
      new THREE.MeshStandardMaterial({
        color: 0x2b3d52,
        emissive: 0x4cc9f0,
        emissiveIntensity: 0.6,
        roughness: 0.4,
        metalness: 0.6,
      })
    );
    spire.position.set(x, 3.9, z);
    spire.castShadow = true;
    this.scene.add(spire);
  }

  addBuilding(listing, x, z, isFeatured, rnd) {
    const h = 16 + rnd() * 22 + (listing.floors > 20 ? 8 : 0);
    const w = 7.4;
    const d = 7.4;
    const rx = 3;
    const ry = clamp(Math.round(h / 3.6), 4, 12);
    const { map, emis } = buildingTextures(rx, ry);

    const mat = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: emis,
      emissive: 0xffffff,
      emissiveIntensity: 0.16,
      roughness: 0.55,
      metalness: 0.4,
      color: 0xe8f2ff,
    });
    this.windowMats.push({ mat, base: 0.16, peak: 1.9 });

    const tint = new THREE.Color(listing.accent);
    const accentMat = new THREE.MeshStandardMaterial({
      color: tint.clone().multiplyScalar(0.55),
      emissive: tint,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.7,
    });
    const store = new THREE.MeshStandardMaterial({
      color: 0x0e1722,
      emissive: tint,
      emissiveIntensity: 0.3,
      roughness: 0.3,
      metalness: 0.6,
    });

    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(geo, [mat, mat, this.roofMat(), this.roofMat(), mat, mat]);
    mesh.position.set(x, 0, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.listingId = listing.id;
    this.scene.add(mesh);
    this.pickables.push(mesh);

    // glowing crown band
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 0.9, d + 0.25), accentMat);
    crown.position.set(x, h - 1.4, z);
    this.scene.add(crown);

    // base plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 1.6, 0.7, d + 1.6), store);
    plinth.position.set(x, 0.35, z);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    // selection halo
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(5.2, 5.9, 64),
      new THREE.MeshBasicMaterial({
        color: tint,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.12, z);
    this.scene.add(ring);

    // selection wireframe cage
    const cage = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(w + 0.6, h + 0.6, d + 0.6)),
      new THREE.LineBasicMaterial({ color: tint, transparent: true, opacity: 0 })
    );
    cage.position.set(x, h / 2, z);
    this.scene.add(cage);

    // floating price pin
    const sprite = labelSprite(fmtMoney(listing.price, true), listing.name, listing.accent);
    sprite.scale.set(11.5, 3.6, 1);
    sprite.position.set(x, h + 5.2, z);
    this.scene.add(sprite);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 16),
      new THREE.MeshBasicMaterial({ color: tint })
    );
    halo.position.set(x, h + 3.1, z);
    this.scene.add(halo);

    this.pins.push({ sprite, halo, baseY: h + 5.2, phase: Math.random() * Math.PI * 2 });
    this.rings.push({ mesh: ring, cage, spin: 0, pulse: false, baseScale: 1, tint });

    this.buildings.set(listing.id, {
      listing,
      mesh,
      crown,
      ring,
      cage,
      sprite,
      halo,
      center: new THREE.Vector3(x, h / 2, z),
      top: h,
      baseAt: 0.001,
    });

    this.animated.push({
      obj: mesh,
      delay: 0.1 + Math.random() * 0.35,
      dur: 1.05,
      from: 0.001,
      to: 1,
      prop: 'scaleY',
    });
    mesh.scale.y = 0.001;
    crown.scale.y = 0.001;
    plinth.scale.y = 0.001;
    this.animated.push(
      { obj: crown, delay: 0.1 + Math.random() * 0.35, dur: 1.05, from: 0.001, to: 1 },
      { obj: plinth, delay: 0.1 + Math.random() * 0.35, dur: 1.05, from: 0.001, to: 1 }
    );
  }

  /* ---------- interaction ---------- */
  bindEvents() {
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.el = this.renderer.domElement;
    this.tooltip = document.getElementById('tooltip');
    this.down = null;

    const clearHover = () => {
      this.hovered = null;
      this.el.style.cursor = 'grab';
      if (this.tooltip) this.tooltip.style.opacity = '0';
    };
    const cancelTap = () => {
      this.down = null;
      clearHover();
    };
    this.el.addEventListener('pointercancel', cancelTap);
    this.el.addEventListener('pointerleave', cancelTap);
    this.el.addEventListener('pointermove', (e) => {
      if (this.down && (this.down.id !== e.pointerId ||
          Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 6)) {
        this.down = null;
      }
      if (e.pointerType === 'touch' || e.buttons) return clearHover();
      this.onMove(e);
    });
    this.el.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0) return cancelTap();
      clearHover();
      this.down = { id: e.pointerId, x: e.clientX, y: e.clientY };
      this.lastInteract = performance.now();
    });
    this.el.addEventListener('pointerup', (e) => {
      if (!this.down || this.down.id !== e.pointerId || e.button !== 0) return cancelTap();
      const moved = Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y);
      this.down = null;
      if (moved > 6) return;
      const hit = this.pickAt(e);
      if (hit) this.select(hit);
      else this.clearSelection();
    });
    this.controls.addEventListener('start', () => {
      this.lastInteract = performance.now();
    });
    this.controls.addEventListener('end', () => {
      this.lastInteract = performance.now();
    });
    window.addEventListener('resize', () => this.resize());
  }

  pickAt(e) {
    const rect = this.el.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    return hits.length ? hits[0].object.userData.listingId : null;
  }

  onMove(e) {
    this.lastInteract = performance.now();
    const id = this.pickAt(e);
    const changed = id !== this.hovered;
    if (changed) {
      this.hovered = id;
      this.el.style.cursor = id ? 'pointer' : 'grab';
    }
    if (id && this.tooltip) {
      if (changed) {
        const { listing } = this.buildings.get(id);
        const title = document.createElement('strong');
        title.textContent = listing.name;
        const subtitle = document.createElement('span');
        subtitle.textContent = fmtMoney(listing.price) + ' · ' + listing.type;
        this.tooltip.replaceChildren(title, subtitle);
      }
      this.tooltip.style.opacity = '1';
      const place = (pointer, size, limit) => {
        const ahead = pointer + 16;
        const pos = ahead + size <= limit - 8 ? ahead : pointer - size - 16;
        return Math.max(8, Math.min(pos, limit - size - 8));
      };
      const left = place(e.clientX, this.tooltip.offsetWidth, window.innerWidth);
      const top = place(e.clientY, this.tooltip.offsetHeight, window.innerHeight);
      this.tooltip.style.transform = 'translate(' + left + 'px, ' + top + 'px)';
    } else if (this.tooltip) {
      this.tooltip.style.opacity = '0';
    }
  }

  select(id) {
    const b = this.buildings.get(id);
    if (!b) return;
    this.selectedId = id;
    this.flyTo(b);
    if (this.onSelect) this.onSelect(b.listing);
  }

  clearSelection() {
    this.selectedId = null;
    if (this.onSelect) this.onSelect(null);
  }

  flyTo(b) {
    const dir = new THREE.Vector3().subVectors(this.camera.position, b.center).setY(0).normalize();
    const dist = 46;
    const toPos = new THREE.Vector3(
      b.center.x + dir.x * dist,
      b.top * 0.9 + 16,
      b.center.z + dir.z * dist
    );
    const toTarget = new THREE.Vector3(b.center.x, b.top * 0.45, b.center.z);
    this.flight = {
      fromPos: this.camera.position.clone(),
      toPos,
      fromTarget: this.controls.target.clone(),
      toTarget,
      t: 0,
      dur: 1.15,
    };
  }

  resetView() {
    this.selectedId = null;
    this.flight = {
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(92, 74, 96),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(0, 10, 0),
      t: 0,
      dur: 1.2,
    };
  }

  orbitTour() {
    this.flight = null;
    this.autoRotate = true;
    this.controls.autoRotate = true;
  }

  setNight(v) {
    this.nightTarget = clamp(v, 0, 1);
  }

  setAutoRotate(v) {
    this.autoRotate = v;
    this.controls.autoRotate = v;
  }

  measureUI() {
    this.uiRects = [];
    for (const sel of ['.panel-left', '.panel-right', '.topbar']) {
      const el = document.querySelector(sel);
      if (!el) continue;
      if (getComputedStyle(el).display === 'none') continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) this.uiRects.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
    }
  }

  resize() {
    this.measureUI();
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  /* ---------- loop ---------- */
  animate() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // intro growth
    for (const a of this.animated) {
      if (a.t === undefined) a.t = -a.delay;
      a.t += dt;
      if (a.t < 0) continue;
      const p = clamp(a.t / a.dur, 0, 1);
      const e = 1 - Math.pow(1 - p, 3);
      a.obj.scale.y = lerp(a.from, a.to, e);
      if (p >= 1) a.done = true;
    }
    this.animated = this.animated.filter((a) => !a.done);

    // day / night blend
    this.night += (this.nightTarget - this.night) * Math.min(1, dt * 3);
    const n = this.night;
    this.sun.intensity = lerp(2.1, 0.22, n);
    this.sun.color.setRGB(lerp(1, 0.45, n), lerp(0.9, 0.6, n), lerp(0.77, 1, n));
    this.hemi.intensity = lerp(0.85, 0.16, n);
    this.ambient.intensity = lerp(0.45, 0.2, n);
    this.rim.intensity = lerp(0.7, 1.1, n);
    this.starMat.opacity = n * 0.9;
    this.scene.background.lerpColors(new THREE.Color(0x0d1726), new THREE.Color(0x04070d), n);
    this.scene.fog.color.copy(this.scene.background);
    for (const w of this.windowMats) {
      w.mat.emissiveIntensity = lerp(w.base, w.peak, n);
    }

    // pins bob
    this.camera.updateMatrixWorld();
    const vp = new THREE.Vector3();
    for (const p of this.pins) {
      const y = p.baseY + Math.sin(t * 1.5 + p.phase) * 0.45;
      p.sprite.position.y = y;
      p.halo.position.y = y - 2.1;
      vp.copy(p.sprite.position).project(this.camera);
      const sx = (vp.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-vp.y * 0.5 + 0.5) * window.innerHeight;
      let behind = false;
      for (const r of this.uiRects) {
        if (sx > r.l - 30 && sx < r.r + 30 && sy > r.t - 20 && sy < r.b + 20) behind = true;
      }
      p.sprite.userData.hide = behind;
      const s = 1 + Math.sin(t * 2.4 + p.phase) * 0.12;
      p.halo.scale.setScalar(s);
    }

    // rings
    for (const r of this.rings) {
      r.mesh.rotation.z += dt * r.spin;
      if (r.pulse) {
        r.mesh.scale.setScalar(1 + Math.sin(t * 1.6) * 0.05);
      }
    }

    // selection state
    for (const [id, b] of this.buildings) {
      const on = id === this.selectedId;
      const hover = id === this.hovered && !on;
      const targetRing = on ? 0.85 : 0;
      b.ring.material.opacity += (targetRing - b.ring.material.opacity) * Math.min(1, dt * 8);
      const targetCage = on ? 0.55 + Math.sin(t * 3) * 0.2 : 0;
      b.cage.material.opacity += (targetCage - b.cage.material.opacity) * Math.min(1, dt * 8);
      const targetCrown = on ? 1.6 : hover ? 1.1 : 0.55;
      b.crown.material.emissiveIntensity +=
        (targetCrown - b.crown.material.emissiveIntensity) * Math.min(1, dt * 6);
      const targetSprite = (on || hover ? 1 : 0.82) * (b.sprite.userData.hide ? 0 : 1);
      b.sprite.material.opacity += (targetSprite - b.sprite.material.opacity) * Math.min(1, dt * 6);
    }

    // camera flight
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = easeInOut(f.t);
      this.camera.position.lerpVectors(f.fromPos, f.toPos, e);
      this.controls.target.lerpVectors(f.fromTarget, f.toTarget, e);
      if (f.t >= 1) this.flight = null;
    }

    // idle autorotate
    const idle = performance.now() - this.lastInteract > 3500;
    this.controls.autoRotate = this.autoRotate && idle && !this.flight;

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this.animate());
  }
}
