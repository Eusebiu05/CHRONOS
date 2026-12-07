import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EPOCHS } from "./data.js";

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const lerp = (a, b, t) => a + (b - a) * t;
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

function pseudoRandom(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function terrainHeight(x, z) {
  const base =
    Math.sin(x * 0.055) * Math.cos(z * 0.048) * 3.2 +
    Math.sin(x * 0.14 + z * 0.09) * 1.15 +
    Math.cos(z * 0.18 - x * 0.04) * 0.8;
  const distance = Math.sqrt(x * x + z * z);
  const flat = distance < 15 ? 0 : Math.min(1, (distance - 15) / 22);
  return base * flat - 0.35;
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function makeSkyTexture(top, bottom) {
  const canvas = makeCanvas(4, 256);
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, top);
  gradient.addColorStop(0.62, bottom);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeGlowTexture() {
  const canvas = makeCanvas(128, 128);
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,236,190,1)");
  gradient.addColorStop(0.25, "rgba(255,190,100,0.75)");
  gradient.addColorStop(0.6, "rgba(255,130,40,0.2)");
  gradient.addColorStop(1, "rgba(255,120,20,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeLabelSprite(text) {
  const canvas = makeCanvas(512, 128);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 512, 128);
  ctx.fillStyle = "rgba(8, 11, 17, 0.72)";
  ctx.strokeStyle = "rgba(216, 166, 74, 0.85)";
  ctx.lineWidth = 3;
  const x = 8;
  const y = 22;
  const w = 496;
  const h = 84;
  const radius = 18;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = "600 38px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f2e3c2";
  ctx.fillText(text, 256, 66, 460);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(4.6, 1.15, 1);
  return sprite;
}

function makeCobbleTexture() {
  const canvas = makeCanvas(512, 512);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#2e3034";
  ctx.fillRect(0, 0, 512, 512);

  const stoneWidth = 58;
  const stoneHeight = 34;
  for (let row = -1; row < 18; row += 1) {
    const offset = row % 2 === 0 ? 0 : stoneWidth / 2;
    for (let column = -1; column < 12; column += 1) {
      const x = column * stoneWidth + offset + 4;
      const y = row * stoneHeight + 4;
      const shade = 70 + Math.floor(pseudoRandom(row * 31 + column * 17) * 55);
      const warm = Math.floor(pseudoRandom(row * 7 + column * 13) * 18);
      ctx.fillStyle = `rgb(${shade + warm}, ${shade + warm - 4}, ${shade})`;
      ctx.beginPath();
      const radius = 8;
      const w = stoneWidth - 8;
      const h = stoneHeight - 8;
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(15, 17, 20, 0.55)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 4);
      ctx.lineTo(x + w - 6, y + 4);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(9, 9);
  return texture;
}

function makeClockTexture() {
  const canvas = makeCanvas(256, 256);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e7d7b1";
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3b2b1d";
  ctx.lineWidth = 8;
  ctx.stroke();

  ctx.fillStyle = "#3b2b1d";
  ctx.font = "bold 22px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const numerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(numerals[i], 128 + Math.cos(angle) * 88, 128 + Math.sin(angle) * 88);
  }

  ctx.strokeStyle = "#2a1c12";
  ctx.lineCap = "round";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(-1.1) * 52, 128 + Math.sin(-1.1) * 52);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(128 + Math.cos(0.4) * 76, 128 + Math.sin(0.4) * 76);
  ctx.stroke();
  ctx.fillStyle = "#8c2f24";
  ctx.beginPath();
  ctx.arc(128, 128, 9, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeGableRoof(width, depth, height, color) {
  const w = width / 2;
  const d = depth / 2;
  const vertices = new Float32Array([
    -w, 0, -d, w, 0, -d, w, 0, d, -w, 0, d,
    0, height, -d, 0, height, d,
  ]);
  const indices = [
    0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 3, 5, 3, 0, 4, 3, 4, 5,
    0, 3, 1, 1, 3, 2,
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.05, flatShading: true }),
  );
}

function makeGothicWindow(width, height, color = 0xffc978) {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(-width / 2, height * 0.68);
  shape.lineTo(0, height);
  shape.lineTo(width / 2, height * 0.68);
  shape.lineTo(width / 2, 0);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  const glass = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
  );
  group.add(glass);

  const frame = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ color: 0x2b2118, wireframe: true, transparent: true, opacity: 0.8 }),
  );
  frame.scale.set(1.04, 1.03, 1);
  group.add(frame);
  return group;
}

function disposeObject(root) {
  root.traverse((object) => {
    if (object.geometry) object.geometry.dispose();
    if (object.material) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (material.map) material.map.dispose();
        material.dispose();
      }
    }
  });
}

export class ChronosWorld {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.scene = null;
    this.camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 500);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 7;
    this.controls.maxDistance = 55;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.16;

    this.epoch = null;
    this.markers = [];
    this.hotspotMeshes = [];
    this.effects = [];
    this.snow = null;
    this.dust = null;
    this.banner = null;
    this.sunRing = null;
    this.avatar = null;
    this.cameraTween = null;
    this.pointerDown = null;
    this.hovered = null;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    this.bindEvents();
    this.animate();
  }

  bindEvents() {
    window.addEventListener("resize", () => this.resize());
    this.canvas.addEventListener("pointerdown", (event) => {
      this.pointerDown = { x: event.clientX, y: event.clientY };
      this.controls.autoRotate = false;
    });
    this.canvas.addEventListener("pointerup", (event) => {
      if (!this.pointerDown) return;
      const moved = Math.hypot(event.clientX - this.pointerDown.x, event.clientY - this.pointerDown.y);
      this.pointerDown = null;
      if (moved > 7) return;
      const hit = this.pick(event.clientX, event.clientY);
      if (hit && this.callbacks.onHotspot) this.callbacks.onHotspot(hit);
    });
    this.canvas.addEventListener("pointermove", (event) => {
      const hit = this.pick(event.clientX, event.clientY);
      if (hit !== this.hovered) {
        this.hovered = hit;
        this.canvas.style.cursor = hit ? "pointer" : "grab";
        if (this.callbacks.onHover) this.callbacks.onHover(hit);
      }
    });
  }

  resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
  }

  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const intersections = this.raycaster.intersectObjects(this.hotspotMeshes, false);
    return intersections.length > 0 ? intersections[0].object.userData.hotspot : null;
  }

  loadEpoch(id, { instant = false } = {}) {
    const data = EPOCHS[id];
    if (!data) return;

    if (this.scene) {
      disposeObject(this.scene);
      this.scene = null;
    }
    this.markers = [];
    this.hotspotMeshes = [];
    this.effects = [];
    this.snow = null;
    this.dust = null;
    this.banner = null;
    this.sunRing = null;
    this.avatar = null;
    this.epoch = id;

    this.scene = new THREE.Scene();
    if (id === "dacia") this.buildDacia();
    else this.buildMedieval();

    this.addHotspots(data);
    this.addAvatar(id);

    const view = data.defaultView;
    this.camera.position.set(...view.position);
    this.controls.target.set(...view.target);
    this.controls.update();
    this.controls.autoRotate = true;
    this.cameraTween = null;

    if (instant) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  // ------------------------------------------------------------------ Dacia

  buildDacia() {
    const scene = this.scene;
    scene.background = new THREE.Color(0x0b1220);
    scene.fog = new THREE.FogExp2(0x182235, 0.0085);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 32, 16),
      new THREE.MeshBasicMaterial({
        map: makeSkyTexture("#050b18", "#4a3a52"),
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    );
    scene.add(sky);

    this.addStars();
    this.addMoon();

    const hemisphere = new THREE.HemisphereLight(0x8ea6c8, 0x2a2118, 1.15);
    scene.add(hemisphere);

    const sun = new THREE.DirectionalLight(0xffd0a0, 2.6);
    sun.position.set(-34, 52, -22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 45;
    sun.shadow.camera.bottom = -45;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    sun.shadow.bias = -0.0007;
    scene.add(sun);

    const ambient = new THREE.AmbientLight(0x3b4055, 0.55);
    scene.add(ambient);

    this.buildTerrain();
    this.buildMountains(0x1a2338, 0xcdd7e2, 90, 130);
    this.buildTrees(0x2d3b2a, 70);

    const stone = new THREE.MeshStandardMaterial({ color: 0x9a927e, roughness: 0.92, metalness: 0.02 });
    const limestone = new THREE.MeshStandardMaterial({ color: 0xb7ad94, roughness: 0.88, metalness: 0.02 });
    const darkStone = new THREE.MeshStandardMaterial({ color: 0x6f6a5d, roughness: 0.95 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x4c3424, roughness: 0.95 });
    const gold = new THREE.MeshStandardMaterial({
      color: 0xd8a64a,
      emissive: 0x6a3d0c,
      emissiveIntensity: 0.5,
      metalness: 0.7,
      roughness: 0.35,
    });

    // Plateau + circular sanctuary.
    const plateau = new THREE.Mesh(new THREE.CylinderGeometry(16, 18, 1.1, 64), stone);
    plateau.position.y = 0.05;
    plateau.receiveShadow = true;
    scene.add(plateau);

    const platform = new THREE.Mesh(new THREE.CylinderGeometry(8.4, 8.8, 0.5, 64), limestone);
    platform.position.y = 0.75;
    platform.receiveShadow = true;
    scene.add(platform);

    const columnCount = 8;
    for (let i = 0; i < columnCount; i += 1) {
      const angle = (i / columnCount) * Math.PI * 2;
      const radius = 6.6;
      const group = new THREE.Group();
      group.position.set(Math.cos(angle) * radius, 1.0, Math.sin(angle) * radius);
      let y = 0;
      for (let block = 0; block < 5; block += 1) {
        const height = 0.62;
        const piece = new THREE.Mesh(
          new THREE.BoxGeometry(0.62 + block * 0.015, height, 0.62 + block * 0.015),
          block % 2 === 0 ? limestone : stone,
        );
        piece.position.y = y + height / 2;
        piece.rotation.y = (block - 2) * 0.035 + angle;
        piece.castShadow = true;
        piece.receiveShadow = true;
        group.add(piece);
        y += height;
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.92), limestone);
      cap.position.y = y + 0.09;
      cap.castShadow = true;
      group.add(cap);
      scene.add(group);
    }

    const altar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1.8), darkStone);
    altar.position.set(0, 1.6, 0);
    altar.castShadow = true;
    altar.receiveShadow = true;
    scene.add(altar);

    const altarDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.72, 0.08, 32),
      new THREE.MeshStandardMaterial({ color: 0xe3b35c, emissive: 0x8a5214, emissiveIntensity: 0.8, metalness: 0.75, roughness: 0.25 }),
    );
    altarDisk.position.set(0, 2.24, 0);
    scene.add(altarDisk);

    this.sunRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.075, 8, 64),
      new THREE.MeshStandardMaterial({ color: 0xf0c069, emissive: 0xb56a18, emissiveIntensity: 0.9, metalness: 0.8, roughness: 0.28 }),
    );
    this.sunRing.position.set(0, 4.3, -0.4);
    scene.add(this.sunRing);

    const halo = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 48),
      new THREE.MeshBasicMaterial({ color: 0xffc76d, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }),
    );
    halo.position.set(0, 4.3, -0.45);
    scene.add(halo);

    // Loose stone blocks.
    const blockGeometry = new THREE.BoxGeometry(0.7, 0.45, 0.7);
    const blocks = new THREE.InstancedMesh(blockGeometry, limestone, 46);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (let i = 0; i < 46; i += 1) {
      const angle = pseudoRandom(i + 3) * Math.PI * 2;
      const radius = 9.5 + pseudoRandom(i + 11) * 5.5;
      const position = new THREE.Vector3(Math.cos(angle) * radius, 0.85, Math.sin(angle) * radius);
      quaternion.setFromEuler(new THREE.Euler(0, pseudoRandom(i + 17) * Math.PI, 0));
      scale.set(0.7 + pseudoRandom(i + 23) * 0.7, 0.7 + pseudoRandom(i + 29) * 0.5, 0.7 + pseudoRandom(i + 31) * 0.7);
      matrix.compose(position, quaternion, scale);
      blocks.setMatrixAt(i, matrix);
    }
    blocks.castShadow = true;
    blocks.receiveShadow = true;
    scene.add(blocks);

    this.buildTower(new THREE.Vector3(-12, 0, -8), wood, darkStone, gold);
    this.buildGate(new THREE.Vector3(9, 0, 8), limestone, wood, gold);
    this.buildBanner(new THREE.Vector3(6, 0, -2), wood, gold);

    this.addBrazier(-7.2, 7.2, 1.0);
    this.addBrazier(7.2, 7.2, 1.0);
    this.addBrazier(-7.2, -7.2, 1.0);
    this.addBrazier(7.2, -7.2, 1.0);

    this.addDust(280, 0x9fb4c9);
  }

  buildTerrain() {
    const geometry = new THREE.PlaneGeometry(220, 220, 120, 120);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.attributes.position;
    const colors = [];
    const color = new THREE.Color();
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const z = position.getZ(i);
      const y = terrainHeight(x, z);
      position.setY(i, y);
      const distance = Math.sqrt(x * x + z * z);
      if (distance < 18) {
        color.setHSL(0.09, 0.14, 0.29 + pseudoRandom(i) * 0.03);
      } else if (y > 2.2) {
        color.setHSL(0.11, 0.18, 0.24 + pseudoRandom(i) * 0.05);
      } else {
        color.setHSL(0.24, 0.24, 0.17 + pseudoRandom(i) * 0.05);
      }
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const terrain = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }),
    );
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  buildMountains(color, snowColor, minRadius, maxRadius) {
    const mountainMaterial = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
    const snowMaterial = new THREE.MeshStandardMaterial({ color: snowColor, roughness: 0.9, flatShading: true });
    for (let i = 0; i < 14; i += 1) {
      const angle = (i / 14) * Math.PI * 2 + pseudoRandom(i) * 0.4;
      const radius = minRadius + pseudoRandom(i + 5) * (maxRadius - minRadius);
      const height = 22 + pseudoRandom(i + 9) * 30;
      const width = 18 + pseudoRandom(i + 13) * 18;
      const mountain = new THREE.Mesh(new THREE.ConeGeometry(width, height, 5), mountainMaterial);
      mountain.position.set(Math.cos(angle) * radius, height / 2 - 3, Math.sin(angle) * radius);
      mountain.rotation.y = pseudoRandom(i + 19) * Math.PI;
      this.scene.add(mountain);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(width * 0.36, height * 0.3, 5), snowMaterial);
      cap.position.set(mountain.position.x, height * 0.84 - 3, mountain.position.z);
      cap.rotation.y = mountain.rotation.y;
      this.scene.add(cap);
    }
  }

  buildTrees(color, count) {
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 1 });
    const crownMaterial = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.32, 3.2, 5), trunkMaterial, count);
    const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 4.6, 6), crownMaterial, count);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (let i = 0; i < count; i += 1) {
      const angle = pseudoRandom(i + 41) * Math.PI * 2;
      const radius = 24 + pseudoRandom(i + 43) * 62;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = terrainHeight(x, z);
      const size = 0.65 + pseudoRandom(i + 47) * 1.1;
      quaternion.setFromEuler(new THREE.Euler(0, pseudoRandom(i + 53) * Math.PI, 0));
      scale.set(size, size, size);
      matrix.compose(new THREE.Vector3(x, y + 1.6 * size, z), quaternion, scale);
      trunks.setMatrixAt(i, matrix);
      matrix.compose(new THREE.Vector3(x, y + 4.3 * size, z), quaternion, scale);
      crowns.setMatrixAt(i, matrix);
    }
    trunks.castShadow = true;
    crowns.castShadow = true;
    this.scene.add(trunks, crowns);
  }

  addStars() {
    const geometry = new THREE.BufferGeometry();
    const positions = [];
    for (let i = 0; i < 700; i += 1) {
      const theta = pseudoRandom(i + 101) * Math.PI * 2;
      const phi = Math.acos(0.15 + pseudoRandom(i + 103) * 0.85);
      const radius = 210;
      positions.push(
        Math.sin(phi) * Math.cos(theta) * radius,
        Math.cos(phi) * radius,
        Math.sin(phi) * Math.sin(theta) * radius,
      );
    }
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const stars = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xfff0c8, size: 0.55, transparent: true, opacity: 0.8, sizeAttenuation: true, fog: false }),
    );
    this.scene.add(stars);
  }

  addMoon() {
    const moon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeGlowTexture(), color: 0xffe3ae, transparent: true, opacity: 0.9, depthWrite: false, fog: false }),
    );
    moon.position.set(-70, 46, -130);
    moon.scale.set(28, 28, 1);
    this.scene.add(moon);
  }

  buildTower(position, wood, stone, gold) {
    const group = new THREE.Group();
    group.position.copy(position);
    for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 5.2, 6), wood);
      post.position.set(x, 2.6, z);
      post.castShadow = true;
      group.add(post);
    }
    const platform = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.32, 3.4), wood);
    platform.position.y = 5.2;
    platform.castShadow = true;
    group.add(platform);

    const railMaterial = wood;
    for (const [x, z, w, d] of [[0, -1.6, 3.4, 0.12], [0, 1.6, 3.4, 0.12], [-1.6, 0, 0.12, 3.4], [1.6, 0, 0.12, 3.4]]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, d), railMaterial);
      rail.position.set(x, 5.85, z);
      group.add(rail);
    }

    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 2.2, 4), stone);
    roof.position.y = 7.1;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    group.add(roof);

    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), wood);
    flagPole.position.set(0, 9.2, 0);
    group.add(flagPole);

    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x8c2f24, side: THREE.DoubleSide, roughness: 0.9 }),
    );
    flag.position.set(0.58, 9.8, 0);
    group.add(flag);

    this.scene.add(group);
  }

  buildGate(position, stone, wood, gold) {
    const group = new THREE.Group();
    group.position.copy(position);
    for (const x of [-1.8, 1.8]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.2, 0.9), stone);
      pillar.position.set(x, 2.6, 0);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.7, 1.1), stone);
    lintel.position.y = 5.4;
    lintel.castShadow = true;
    group.add(lintel);

    const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 24), gold);
    emblem.rotation.z = Math.PI / 2;
    emblem.position.set(0, 5.4, 0.62);
    group.add(emblem);

    const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.2, 6), wood);
    torch.position.set(0, 6.2, 0);
    group.add(torch);
    this.scene.add(group);
    this.addFireSprite(group.position.clone().add(new THREE.Vector3(0, 6.9, 0)), 0.8);
  }

  buildBanner(position, wood, gold) {
    const group = new THREE.Group();
    group.position.copy(position);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.4, 7), wood);
    pole.position.y = 2.7;
    pole.castShadow = true;
    group.add(pole);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.2, 5), gold);
    head.position.set(0.2, 5.3, 0);
    head.rotation.z = -0.55;
    group.add(head);

    const clothGeometry = new THREE.PlaneGeometry(1.25, 2.8, 8, 12);
    const cloth = new THREE.Mesh(
      clothGeometry,
      new THREE.MeshStandardMaterial({ color: 0x7a1f1a, side: THREE.DoubleSide, roughness: 0.9, metalness: 0.05 }),
    );
    cloth.position.set(0.72, 3.4, 0);
    cloth.rotation.y = -0.15;
    group.add(cloth);
    this.banner = cloth;
    this.scene.add(group);
  }

  addFireSprite(position, scale = 1) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: makeGlowTexture(), color: 0xff9a3c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    sprite.position.copy(position);
    sprite.scale.set(1.6 * scale, 1.6 * scale, 1);
    this.scene.add(sprite);
    this.effects.push({ type: "glow", sprite, base: position.clone(), scale, phase: Math.random() * 6 });
  }

  addBrazier(x, z, scale) {
    const group = new THREE.Group();
    group.position.set(x, 0.8, z);
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.38, 0.5, 12),
      new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.9 }),
    );
    bowl.position.y = 0.25;
    bowl.castShadow = true;
    group.add(bowl);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.28, 0.8, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a332c, roughness: 1 }),
    );
    stem.position.y = -0.35;
    group.add(stem);
    this.scene.add(group);

    const count = 28;
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 0.7;
      positions[i * 3 + 1] = Math.random() * 1.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.7;
      velocities.push({ x: (Math.random() - 0.5) * 0.35, y: 0.7 + Math.random() * 0.9, z: (Math.random() - 0.5) * 0.35 });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xffa54a, size: 0.2, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    points.position.set(x, 1.35, z);
    this.scene.add(points);

    const light = new THREE.PointLight(0xff7a2a, 12 * scale, 11, 2);
    light.position.set(x, 1.9, z);
    this.scene.add(light);

    this.effects.push({ type: "fire", points, positions, velocities, light, base: new THREE.Vector3(x, 1.35, z), phase: Math.random() * 10 });
    this.addFireSprite(new THREE.Vector3(x, 1.8, z), scale);
  }

  addDust(count, color) {
    const positions = new Float32Array(count * 3);
    const speeds = [];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 70;
      positions[i * 3 + 1] = 0.8 + Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 70;
      speeds.push(0.08 + Math.random() * 0.25);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color, size: 0.11, transparent: true, opacity: 0.55, depthWrite: false, sizeAttenuation: true }),
    );
    this.scene.add(points);
    this.dust = { points, positions, speeds, count };
  }

  // --------------------------------------------------------------- Medieval

  buildMedieval() {
    const scene = this.scene;
    scene.background = new THREE.Color(0x0a1424);
    scene.fog = new THREE.FogExp2(0x27303d, 0.0065);

    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(280, 32, 16),
      new THREE.MeshBasicMaterial({
        map: makeSkyTexture("#07101f", "#7b6876"),
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    );
    scene.add(sky);

    const hemisphere = new THREE.HemisphereLight(0x9db4d6, 0x2b2b33, 1.05);
    scene.add(hemisphere);

    const moonLight = new THREE.DirectionalLight(0xbfd4ff, 2.1);
    moonLight.position.set(32, 44, 18);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(1024, 1024);
    moonLight.shadow.camera.left = -50;
    moonLight.shadow.camera.right = 50;
    moonLight.shadow.camera.top = 50;
    moonLight.shadow.camera.bottom = -50;
    moonLight.shadow.camera.near = 1;
    moonLight.shadow.camera.far = 150;
    moonLight.shadow.bias = -0.0007;
    scene.add(moonLight);

    scene.add(new THREE.AmbientLight(0x353a48, 0.65));

    this.buildMountains(0x1a2436, 0xdbe6f2, 105, 155);

    const cobble = makeCobbleTexture();
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 220),
      new THREE.MeshStandardMaterial({ map: cobble, roughness: 0.92, metalness: 0.02 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const square = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 34),
      new THREE.MeshStandardMaterial({ map: cobble.clone(), color: 0xb9a78a, roughness: 0.9 }),
    );
    square.material.map.repeat.set(5, 5);
    square.material.map.needsUpdate = true;
    square.rotation.x = -Math.PI / 2;
    square.position.y = 0.02;
    square.receiveShadow = true;
    scene.add(square);

    const stone = new THREE.MeshStandardMaterial({ color: 0x5b5a57, roughness: 0.95 });
    const darkStone = new THREE.MeshStandardMaterial({ color: 0x3c3b3c, roughness: 0.96 });
    const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.9, flatShading: true });
    const warmLight = new THREE.MeshBasicMaterial({ color: 0xffc26b, transparent: true, opacity: 0.8 });

    this.buildBlackChurch(new THREE.Vector3(-6, 0, -12), stone, darkStone, roofMaterial, warmLight);
    this.buildClockTower(new THREE.Vector3(10, 0, -6), stone, roofMaterial);
    this.buildCouncilHouse(new THREE.Vector3(2, 0, 2), stone, roofMaterial, warmLight);

    const houseColors = [0x8b6f4e, 0x6c7d76, 0x7d4f4a, 0xa58b62, 0x5c6a7a, 0x8a7b5a];
    const houses = [
      [-16, -2, 0.3], [-17, 8, 0.15], [-13, 16, -0.2], [-3, 18, 0.1],
      [12, 16, -0.1], [18, 9, 0.25], [18, -1, -0.3], [12, -16, 0.1],
    ];
    houses.forEach(([x, z, rotation], index) => {
      this.buildHouse(
        new THREE.Vector3(x, 0, z),
        rotation,
        6 + (index % 3),
        8 + (index % 2) * 2,
        7 + (index % 4),
        houseColors[index % houseColors.length],
        roofMaterial,
        warmLight,
      );
    });

    this.buildWell(new THREE.Vector3(0, 0, 9), stone, roofMaterial);
    this.addTorch(-9, 9);
    this.addTorch(9, 9);
    this.addTorch(-9, -8);
    this.addTorch(9, -8);

    this.addSnow(700);
  }

  buildBlackChurch(position, stone, darkStone, roofMaterial, warmLight) {
    const group = new THREE.Group();
    group.position.copy(position);

    const nave = new THREE.Mesh(new THREE.BoxGeometry(11, 12, 20), stone);
    nave.position.set(0, 6, 0);
    nave.castShadow = true;
    nave.receiveShadow = true;
    group.add(nave);

    const roof = makeGableRoof(12.4, 21.4, 5.4, 0x262a31);
    roof.position.set(0, 12, 0);
    roof.castShadow = true;
    group.add(roof);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(4.6, 26, 4.6), stone);
    tower.position.set(0, 13, 10.2);
    tower.castShadow = true;
    group.add(tower);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 9, 4), roofMaterial);
    spire.position.set(0, 30.5, 10.2);
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;
    group.add(spire);

    const crossVertical = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), new THREE.MeshStandardMaterial({ color: 0x2a2018 }));
    crossVertical.position.set(0, 36.2, 10.2);
    group.add(crossVertical);
    const crossHorizontal = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0x2a2018 }));
    crossHorizontal.position.set(0, 36.7, 10.2);
    group.add(crossHorizontal);

    const roseFrame = new THREE.Mesh(
      new THREE.TorusGeometry(2.2, 0.16, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.8 }),
    );
    roseFrame.position.set(0, 18, 12.55);
    group.add(roseFrame);

    const rose = new THREE.Mesh(new THREE.CircleGeometry(2.05, 32), warmLight);
    rose.position.set(0, 18, 12.54);
    group.add(rose);

    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 0.08), new THREE.MeshStandardMaterial({ color: 0x2a2018 }));
      spoke.position.set(Math.cos(angle) * 1.0, 18 + Math.sin(angle) * 1.0, 12.6);
      spoke.rotation.z = angle;
      group.add(spoke);
    }

    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i += 1) {
        const window = makeGothicWindow(1.1, 4.2);
        window.position.set(side * 5.55, 5.5, -7 + i * 3.6);
        window.rotation.y = side * Math.PI / 2;
        group.add(window);
      }
      for (let i = 0; i < 4; i += 1) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8.5, 1.1), darkStone);
        buttress.position.set(side * 6.0, 4.2, -8 + i * 5.2);
        buttress.castShadow = true;
        group.add(buttress);
      }
    }

    for (let i = 0; i < 3; i += 1) {
      const window = makeGothicWindow(1.0, 3.6);
      window.position.set(-2.4 + i * 2.4, 5.4, 12.56);
      group.add(window);
    }

    const portal = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4.2, 0.4), darkStone);
    portal.position.set(0, 2.1, 12.7);
    group.add(portal);

    this.scene.add(group);
    this.addFireSprite(new THREE.Vector3(position.x, 19.5, position.z + 13.2), 1.1);
  }

  buildClockTower(position, stone, roofMaterial) {
    const group = new THREE.Group();
    group.position.copy(position);

    const base = new THREE.Mesh(new THREE.BoxGeometry(5.4, 18, 5.4), stone);
    base.position.y = 9;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const balcony = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.5, 6.4), stone);
    balcony.position.y = 15.2;
    group.add(balcony);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 7, 4), roofMaterial);
    roof.position.y = 21.5;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    group.add(roof);

    const clock = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 32),
      new THREE.MeshBasicMaterial({ map: makeClockTexture() }),
    );
    clock.position.set(0, 12.5, 2.73);
    group.add(clock);

    const clockFrame = new THREE.Mesh(
      new THREE.TorusGeometry(1.82, 0.13, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.8 }),
    );
    clockFrame.position.set(0, 12.5, 2.78);
    group.add(clockFrame);

    for (let i = 0; i < 3; i += 1) {
      const window = makeGothicWindow(0.9, 3.0, 0xffc978);
      window.position.set(-1.2 + i * 1.2, 5.4, 2.74);
      group.add(window);
    }

    this.scene.add(group);
  }

  buildCouncilHouse(position, stone, roofMaterial, warmLight) {
    const group = new THREE.Group();
    group.position.copy(position);

    const body = new THREE.Mesh(new THREE.BoxGeometry(13, 7, 8), stone);
    body.position.y = 3.5;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const roof = makeGableRoof(13.8, 8.8, 3.8, 0x2d3139);
    roof.position.y = 7;
    roof.castShadow = true;
    group.add(roof);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(3, 11, 3), stone);
    tower.position.set(0, 8.5, 0);
    tower.castShadow = true;
    group.add(tower);

    const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.5, 4), roofMaterial);
    towerRoof.position.set(0, 16.2, 0);
    towerRoof.rotation.y = Math.PI / 4;
    group.add(towerRoof);

    for (let i = 0; i < 5; i += 1) {
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.4, 8), stone);
      column.position.set(-4.6 + i * 2.3, 1.7, 4.2);
      column.castShadow = true;
      group.add(column);
    }
    const arcade = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.5, 0.7), stone);
    arcade.position.set(0, 3.5, 4.2);
    group.add(arcade);

    for (let i = 0; i < 4; i += 1) {
      const window = makeGothicWindow(0.9, 2.6, 0xffc978);
      window.position.set(-4.2 + i * 2.8, 4.8, 4.06);
      group.add(window);
    }

    this.scene.add(group);
    this.addFireSprite(new THREE.Vector3(position.x, 5.5, position.z + 4.5), 0.7);
  }

  buildHouse(position, rotation, width, depth, height, color, roofMaterial, warmLight) {
    const group = new THREE.Group();
    group.position.copy(position);
    group.rotation.y = rotation;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color, roughness: 0.92 }),
    );
    body.position.y = height / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const roof = makeGableRoof(width + 0.8, depth + 0.8, 2.6, 0x2b2f37);
    roof.position.y = height;
    roof.castShadow = true;
    group.add(roof);

    const windowMaterial = new THREE.MeshBasicMaterial({ color: 0xffc978, transparent: true, opacity: 0.8 });
    for (let floor = 0; floor < 2; floor += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const window = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.1), windowMaterial);
        window.position.set(i * 1.5, 1.8 + floor * 2.1, depth / 2 + 0.02);
        group.add(window);
      }
    }

    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.0), new THREE.MeshBasicMaterial({ color: 0x2a1d14 }));
    door.position.set(0, 1.0, depth / 2 + 0.03);
    group.add(door);

    this.scene.add(group);
    if (Math.random() > 0.55) {
      this.addFireSprite(new THREE.Vector3(position.x, height * 0.55, position.z + depth * 0.55), 0.45);
    }
  }

  buildWell(position, stone, roofMaterial) {
    const group = new THREE.Group();
    group.position.copy(position);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 1.1, 12), stone);
    base.position.y = 0.55;
    base.castShadow = true;
    group.add(base);
    for (const x of [-1.0, 1.0]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 0.18), new THREE.MeshStandardMaterial({ color: 0x3a2a1e }));
      post.position.set(x, 1.8, 0);
      group.add(post);
    }
    const roof = makeGableRoof(2.8, 1.8, 0.9, 0x2b2f37);
    roof.position.y = 3.1;
    group.add(roof);
    this.scene.add(group);
  }

  addTorch(x, z) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.14, 3.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 1 }),
    );
    pole.position.y = 1.6;
    group.add(pole);
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.22, 0.5, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a332c, roughness: 1 }),
    );
    basket.position.y = 3.3;
    group.add(basket);
    this.scene.add(group);

    const light = new THREE.PointLight(0xff8a3a, 9, 12, 2);
    light.position.set(x, 3.7, z);
    this.scene.add(light);

    const positions = new Float32Array(18 * 3);
    const velocities = [];
    for (let i = 0; i < 18; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 0.4;
      positions[i * 3 + 1] = Math.random() * 1.0;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
      velocities.push({ x: (Math.random() - 0.5) * 0.2, y: 0.6 + Math.random() * 0.6, z: (Math.random() - 0.5) * 0.2 });
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xffa54a, size: 0.16, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    points.position.set(x, 3.55, z);
    this.scene.add(points);
    this.effects.push({ type: "fire", points, positions, velocities, light, base: new THREE.Vector3(x, 3.55, z), phase: Math.random() * 10 });
    this.addFireSprite(new THREE.Vector3(x, 3.8, z), 0.6);
  }

  addSnow(count) {
    const positions = new Float32Array(count * 3);
    const speeds = [];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 40;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      speeds.push(0.5 + Math.random() * 1.4);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xe8f0ff, size: 0.18, transparent: true, opacity: 0.72, depthWrite: false }),
    );
    this.scene.add(points);
    this.snow = { points, positions, speeds, count };
  }

  // ----------------------------------------------------------------- shared

  addHotspots(data) {
    const gold = new THREE.MeshStandardMaterial({
      color: 0xd8a64a,
      emissive: 0x6a3d0c,
      emissiveIntensity: 0.7,
      metalness: 0.7,
      roughness: 0.3,
    });
    const invisible = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    for (const hotspot of Object.values(data.hotspots)) {
      const group = new THREE.Group();
      group.position.set(...hotspot.position);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.065, 8, 28), gold);
      ring.rotation.x = Math.PI / 2;
      group.add(ring);

      const sprite = makeLabelSprite(hotspot.label);
      sprite.position.y = 0.95;
      group.add(sprite);

      const hit = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8), invisible);
      hit.userData.hotspot = hotspot.id;
      group.add(hit);
      this.hotspotMeshes.push(hit);

      this.scene.add(group);
      this.markers.push({ id: hotspot.id, group, ring, sprite, baseY: hotspot.position[1], phase: Math.random() * 6 });
    }
  }

  addAvatar(epoch) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.36, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x2c3542, metalness: 0.6, roughness: 0.35 }),
    );
    body.position.y = 0.28;
    body.castShadow = true;
    group.add(body);

    const top = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.18, 0.56),
      new THREE.MeshStandardMaterial({ color: 0x46566b, metalness: 0.5, roughness: 0.4 }),
    );
    top.position.y = 0.54;
    group.add(top);

    for (const [x, z] of [[-0.58, -0.3], [0.58, -0.3], [-0.58, 0.3], [0.58, 0.3]]) {
      const wheel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.19, 0.12, 12),
        new THREE.MeshStandardMaterial({ color: 0x14181e, roughness: 0.9 }),
      );
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.2, z);
      group.add(wheel);
    }

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.035, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0xd8a64a, emissive: 0xb56a18, emissiveIntensity: 1.1, metalness: 0.6, roughness: 0.25 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;
    group.add(ring);

    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffe2a8, emissive: 0xffb347, emissiveIntensity: 1.4 }),
    );
    orb.position.set(0, 0.75, 0);
    group.add(orb);

    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.45, 5),
      new THREE.MeshStandardMaterial({ color: 0x8b98a8, metalness: 0.7, roughness: 0.3 }),
    );
    antenna.position.set(0.25, 0.86, 0);
    group.add(antenna);

    const start = epoch === "dacia" ? new THREE.Vector3(0, 0, 10.5) : new THREE.Vector3(0, 0, 10.5);
    group.position.set(start.x, 0.05, start.z);
    this.scene.add(group);

    this.avatar = {
      group,
      ring,
      orb,
      x: start.x,
      z: start.z,
      heading: Math.PI,
      vx: 0,
      vy: 0,
      w: 0,
      until: 0,
    };
    group.rotation.y = this.avatar.heading;
  }

  moveAvatar(vx, vy, w, ms) {
    if (!this.avatar) return;
    this.avatar.vx = vx;
    this.avatar.vy = vy;
    this.avatar.w = w;
    this.avatar.until = performance.now() + ms;
  }

  stopAvatar() {
    if (!this.avatar) return;
    this.avatar.vx = 0;
    this.avatar.vy = 0;
    this.avatar.w = 0;
    this.avatar.until = 0;
  }

  focusHotspot(id) {
    const data = EPOCHS[this.epoch];
    const hotspot = data && data.hotspots[id];
    if (!hotspot) return;
    this.tweenCamera(
      new THREE.Vector3(...hotspot.camera),
      new THREE.Vector3(...hotspot.target),
      1.15,
    );
  }

  resetView() {
    const data = EPOCHS[this.epoch];
    if (!data) return;
    this.tweenCamera(
      new THREE.Vector3(...data.defaultView.position),
      new THREE.Vector3(...data.defaultView.target),
      1.2,
    );
  }

  tweenCamera(position, target, duration) {
    this.controls.autoRotate = false;
    this.cameraTween = {
      fromPosition: this.camera.position.clone(),
      toPosition: position.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: target.clone(),
      started: performance.now(),
      duration: duration * 1000,
    };
  }

  updateEffects(dt) {
    for (const effect of this.effects) {
      if (effect.type === "glow") {
        const pulse = 0.86 + Math.sin(this.elapsed * 9 + effect.phase) * 0.12;
        effect.sprite.scale.set(1.6 * effect.scale * pulse, 1.6 * effect.scale * pulse, 1);
        effect.sprite.position.y = effect.base.y + Math.sin(this.elapsed * 5 + effect.phase) * 0.06;
      } else if (effect.type === "fire") {
        const positions = effect.positions;
        for (let i = 0; i < effect.velocities.length; i += 1) {
          const velocity = effect.velocities[i];
          positions[i * 3] += velocity.x * dt;
          positions[i * 3 + 1] += velocity.y * dt;
          positions[i * 3 + 2] += velocity.z * dt;
          if (positions[i * 3 + 1] > 1.8) {
            positions[i * 3] = (Math.random() - 0.5) * 0.55;
            positions[i * 3 + 1] = 0;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 0.55;
          }
        }
        effect.points.geometry.attributes.position.needsUpdate = true;
        effect.light.intensity = 8 + Math.sin(this.elapsed * 12 + effect.phase) * 2.5 + Math.random() * 1.5;
      }
    }

    if (this.dust) {
      const { positions, speeds, count } = this.dust;
      for (let i = 0; i < count; i += 1) {
        positions[i * 3 + 1] += speeds[i] * dt;
        positions[i * 3] += Math.sin(this.elapsed * 0.2 + i) * dt * 0.15;
        if (positions[i * 3 + 1] > 16) {
          positions[i * 3 + 1] = 0.8;
          positions[i * 3] = (Math.random() - 0.5) * 70;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 70;
        }
      }
      this.dust.points.geometry.attributes.position.needsUpdate = true;
    }

    if (this.snow) {
      const { positions, speeds, count } = this.snow;
      for (let i = 0; i < count; i += 1) {
        positions[i * 3 + 1] -= speeds[i] * dt;
        positions[i * 3] += Math.sin(this.elapsed * 0.6 + i) * dt * 0.3;
        if (positions[i * 3 + 1] < 0) {
          positions[i * 3 + 1] = 38;
          positions[i * 3] = (Math.random() - 0.5) * 90;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
        }
      }
      this.snow.points.geometry.attributes.position.needsUpdate = true;
    }

    if (this.banner) {
      const position = this.banner.geometry.attributes.position;
      for (let i = 0; i < position.count; i += 1) {
        const y = position.getY(i);
        position.setZ(i, Math.sin(this.elapsed * 2.2 + y * 2.2) * 0.12);
      }
      position.needsUpdate = true;
      this.banner.geometry.computeVertexNormals();
    }

    if (this.sunRing) {
      this.sunRing.rotation.z += dt * 0.35;
    }

    for (const marker of this.markers) {
      marker.group.position.y = marker.baseY + Math.sin(this.elapsed * 2 + marker.phase) * 0.22;
      marker.ring.rotation.z += dt * 1.6;
      const pulse = 1 + Math.sin(this.elapsed * 3 + marker.phase) * 0.06;
      marker.ring.scale.setScalar(pulse);
    }
  }

  updateAvatar(dt) {
    if (!this.avatar) return;
    const avatar = this.avatar;
    const now = performance.now();
    if (avatar.until && now > avatar.until) {
      avatar.vx = 0;
      avatar.vy = 0;
      avatar.w = 0;
      avatar.until = 0;
    }

    const speed = 2.4;
    const turnSpeed = 1.8;
    const forward = (avatar.vx / 1000) * speed;
    const strafe = (avatar.vy / 1000) * speed;
    const turn = (avatar.w / 1000) * turnSpeed;
    const sin = Math.sin(avatar.heading);
    const cos = Math.cos(avatar.heading);

    avatar.x += (forward * sin + strafe * cos) * dt;
    avatar.z += (forward * cos - strafe * sin) * dt;
    avatar.heading += turn * dt;
    avatar.x = clamp(avatar.x, -15, 15);
    avatar.z = clamp(avatar.z, -15, 15);

    avatar.group.position.set(avatar.x, 0.05 + Math.sin(this.elapsed * 4) * 0.015, avatar.z);
    avatar.group.rotation.y = avatar.heading;
    avatar.ring.rotation.z += dt * 2.4;
    avatar.orb.material.emissiveIntensity = 1.1 + Math.sin(this.elapsed * 5) * 0.35;
  }

  updateCameraTween() {
    if (!this.cameraTween) return;
    const tween = this.cameraTween;
    const elapsed = performance.now() - tween.started;
    const t = clamp(elapsed / tween.duration, 0, 1);
    const eased = easeInOut(t);
    this.camera.position.lerpVectors(tween.fromPosition, tween.toPosition, eased);
    this.controls.target.lerpVectors(tween.fromTarget, tween.toTarget, eased);
    if (t >= 1) this.cameraTween = null;
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.scene) {
      this.updateEffects(dt);
      this.updateAvatar(dt);
      this.updateCameraTween();
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    }
  }
}
