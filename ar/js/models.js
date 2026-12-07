import * as THREE from "three";

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function glowTexture() {
  const canvas = makeCanvas(128, 128);
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,244,214,1)");
  gradient.addColorStop(0.22, "rgba(255,196,110,0.82)");
  gradient.addColorStop(0.6, "rgba(255,130,40,0.18)");
  gradient.addColorStop(1, "rgba(255,120,20,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function shadowTexture() {
  const canvas = makeCanvas(256, 256);
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
  gradient.addColorStop(0, "rgba(0,0,0,0.55)");
  gradient.addColorStop(0.55, "rgba(0,0,0,0.28)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function cobbleTexture() {
  const canvas = makeCanvas(256, 256);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#313337";
  ctx.fillRect(0, 0, 256, 256);
  const stoneWidth = 30;
  const stoneHeight = 18;
  for (let row = -1; row < 16; row += 1) {
    const offset = row % 2 === 0 ? 0 : stoneWidth / 2;
    for (let column = -1; column < 10; column += 1) {
      const x = column * stoneWidth + offset + 2;
      const y = row * stoneHeight + 2;
      const shade = 76 + Math.floor(Math.random() * 48);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 4})`;
      ctx.beginPath();
      ctx.roundRect(x, y, stoneWidth - 4, stoneHeight - 4, 4);
      ctx.fill();
      ctx.strokeStyle = "rgba(12,14,17,0.6)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  return texture;
}

function clockTexture() {
  const canvas = makeCanvas(128, 128);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e7d7b1";
  ctx.beginPath();
  ctx.arc(64, 64, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3b2b1d";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = "#3b2b1d";
  ctx.font = "bold 12px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(String(i === 0 ? 12 : i), 64 + Math.cos(angle) * 44, 64 + Math.sin(angle) * 44);
  }
  ctx.strokeStyle = "#2a1c12";
  ctx.lineCap = "round";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 24);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(92, 76);
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function labelSprite(text, accent = "#d8a64a") {
  const canvas = makeCanvas(512, 112);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 512, 112);
  ctx.fillStyle = "rgba(7, 10, 15, 0.82)";
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(10, 16, 492, 80, 18);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f4e6c6";
  ctx.font = "600 36px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 58, 456);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.082, 0.018, 1);
  sprite.renderOrder = 20;
  return sprite;
}

function plaque(text, accent = "#d8a64a") {
  const canvas = makeCanvas(512, 128);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#171b20";
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = "#f0dfb8";
  ctx.font = "600 34px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 64, 470);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.037), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.019, 0.19);
  return mesh;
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
    new THREE.MeshStandardMaterial({ color, roughness: 0.86, metalness: 0.04, flatShading: true }),
  );
}

function gothicWindow(width, height, color = 0xffc978) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(-width / 2, height * 0.7);
  shape.lineTo(0, height);
  shape.lineTo(width / 2, height * 0.7);
  shape.lineTo(width / 2, 0);
  shape.closePath();
  return new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
}

function makeBase(radius, topMaterial, plaqueText, accent) {
  const group = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.92, metalness: 0.04 });
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.03, 0.012, 64), stone);
  rim.position.y = 0.006;
  rim.castShadow = true;
  rim.receiveShadow = true;
  group.add(rim);

  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.985, radius * 0.985, 0.005, 64), topMaterial);
  top.position.y = 0.0145;
  top.receiveShadow = true;
  group.add(top);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.88, 0.0016, 6, 64),
    new THREE.MeshStandardMaterial({ color: 0xd8a64a, emissive: 0x6a3d0c, emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.25 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.018;
  group.add(ring);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 1.12, 48),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity: 0.55, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.001;
  shadow.userData.contactShadow = true;
  group.add(shadow);

  const frontPlaque = plaque(plaqueText, accent);
  frontPlaque.rotation.set(-0.08, 0, 0);
  frontPlaque.position.set(0, 0.021, radius * 1.026);
  frontPlaque.scale.set(0.92, 0.82, 1);
  group.add(frontPlaque);
  return group;
}

function addHotspots(group, epochData, result) {
  const accent = epochData.accent || "#d8a64a";
  for (const hotspot of Object.values(epochData.hotspots)) {
    const marker = new THREE.Group();
    marker.position.set(...hotspot.position);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.0075, 0.0011, 6, 24),
      new THREE.MeshStandardMaterial({ color: 0xf0c069, emissive: 0xb56a18, emissiveIntensity: 1.1, metalness: 0.7, roughness: 0.25 }),
    );
    ring.rotation.x = Math.PI / 2;
    marker.add(ring);

    const label = labelSprite(hotspot.label, accent);
    label.position.y = 0.024;
    label.userData.hotspot = hotspot.id;
    marker.add(label);

    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    hit.userData.hotspot = hotspot.id;
    marker.add(hit);

    group.add(marker);
    result.hotspotMeshes.push(hit, label);
    result.markers.push({ id: hotspot.id, group: marker, ring, label, baseY: hotspot.position[1], phase: Math.random() * 6 });
  }
}

function addFireSprite(group, position, scale, fireList) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color: 0xffa54a,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sprite.position.copy(position);
  sprite.scale.set(scale, scale, 1);
  group.add(sprite);
  fireList.push({ sprite, baseScale: scale, phase: Math.random() * 8 });
}

// --------------------------------------------------------------- Dacia model

export function buildDaciaDiorama(epochData) {
  const result = { group: new THREE.Group(), hotspotMeshes: [], markers: [], labels: [], update: null };
  const group = result.group;
  const accent = epochData.accent || "#d8a64a";

  const grass = new THREE.MeshStandardMaterial({ color: 0x3f4b32, roughness: 1, flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: 0x9a927e, roughness: 0.95, metalness: 0.02 });
  const limestone = new THREE.MeshStandardMaterial({ color: 0xb7ad94, roughness: 0.9, metalness: 0.02 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x6a6559, roughness: 0.96 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4c3424, roughness: 0.95 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8a64a, emissive: 0x7a4a12, emissiveIntensity: 0.75, metalness: 0.8, roughness: 0.28 });

  const baseTop = new THREE.MeshStandardMaterial({ color: 0x4b513c, roughness: 1 });
  group.add(makeBase(0.24, baseTop, "SARMIZEGETUSA REGIA · MACHETĂ", accent));

  const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.018, 48), grass);
  mound.position.y = 0.026;
  mound.receiveShadow = true;
  group.add(mound);

  const platform = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.124, 0.008, 48), limestone);
  platform.position.y = 0.039;
  platform.receiveShadow = true;
  platform.castShadow = true;
  group.add(platform);

  const columnCount = 8;
  for (let i = 0; i < columnCount; i += 1) {
    const angle = (i / columnCount) * Math.PI * 2;
    const radius = 0.087;
    const column = new THREE.Group();
    column.position.set(Math.cos(angle) * radius, 0.043, Math.sin(angle) * radius);
    for (let block = 0; block < 5; block += 1) {
      const height = 0.0095;
      const piece = new THREE.Mesh(
        new THREE.BoxGeometry(0.0085 + block * 0.0003, height, 0.0085 + block * 0.0003),
        block % 2 === 0 ? limestone : stone,
      );
      piece.position.y = block * height + height / 2;
      piece.rotation.y = (block - 2) * 0.05 + angle;
      piece.castShadow = true;
      column.add(piece);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.0025, 0.013), limestone);
    cap.position.y = 5 * 0.0095 + 0.0012;
    cap.castShadow = true;
    column.add(cap);
    group.add(column);
  }

  const altar = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.024), darkStone);
  altar.position.y = 0.052;
  altar.castShadow = true;
  group.add(altar);
  const altarDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.0015, 24), gold);
  altarDisk.position.y = 0.061;
  group.add(altarDisk);

  const sunRing = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0014, 6, 48), gold);
  sunRing.position.set(0, 0.087, -0.006);
  group.add(sunRing);

  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(0.029, 32),
    new THREE.MeshBasicMaterial({ color: 0xffc76d, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
  );
  halo.position.set(0, 0.087, -0.007);
  group.add(halo);

  // Loose stones around the sanctuary.
  for (let i = 0; i < 24; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.135 + Math.random() * 0.075;
    const block = new THREE.Mesh(
      new THREE.BoxGeometry(0.006 + Math.random() * 0.008, 0.004 + Math.random() * 0.004, 0.006 + Math.random() * 0.008),
      limestone,
    );
    block.position.set(Math.cos(angle) * radius, 0.037, Math.sin(angle) * radius);
    block.rotation.y = Math.random() * Math.PI;
    block.castShadow = true;
    group.add(block);
  }

  // Watchtower.
  const tower = new THREE.Group();
  tower.position.set(-0.155, 0.028, -0.1);
  for (const [x, z] of [[-0.009, -0.009], [0.009, -0.009], [-0.009, 0.009], [0.009, 0.009]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0024, 0.055, 5), wood);
    post.position.set(x, 0.0275, z);
    post.castShadow = true;
    tower.add(post);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.003, 0.026), wood);
  deck.position.y = 0.056;
  tower.add(deck);
  for (const [x, z, w, d] of [[0, -0.012, 0.026, 0.001], [0, 0.012, 0.026, 0.001], [-0.012, 0, 0.001, 0.026], [0.012, 0, 0.001, 0.026]]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.009, d), wood);
    rail.position.set(x, 0.062, z);
    tower.add(rail);
  }
  const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.016, 4), darkStone);
  towerRoof.position.y = 0.074;
  towerRoof.rotation.y = Math.PI / 4;
  towerRoof.castShadow = true;
  tower.add(towerRoof);
  group.add(tower);

  // Royal gate.
  const gate = new THREE.Group();
  gate.position.set(0.115, 0.028, 0.105);
  for (const x of [-0.018, 0.018]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.052, 0.009), stone);
    pillar.position.set(x, 0.026, 0);
    pillar.castShadow = true;
    gate.add(pillar);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.007, 0.011), stone);
  lintel.position.y = 0.055;
  lintel.castShadow = true;
  gate.add(lintel);
  const emblem = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.001, 16), gold);
  emblem.rotation.z = Math.PI / 2;
  emblem.position.set(0, 0.055, 0.0065);
  gate.add(emblem);
  group.add(gate);

  // Draco banner.
  const bannerGroup = new THREE.Group();
  bannerGroup.position.set(0.085, 0.028, -0.03);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0018, 0.07, 5), wood);
  pole.position.y = 0.035;
  bannerGroup.add(pole);
  const dragon = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.016, 5), gold);
  dragon.position.set(0.002, 0.071, 0);
  dragon.rotation.z = -0.6;
  bannerGroup.add(dragon);
  const clothGeometry = new THREE.PlaneGeometry(0.02, 0.038, 6, 8);
  const cloth = new THREE.Mesh(
    clothGeometry,
    new THREE.MeshStandardMaterial({ color: 0x7a1f1a, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  cloth.position.set(0.011, 0.045, 0);
  bannerGroup.add(cloth);
  group.add(bannerGroup);

  // Braziers.
  const fireList = [];
  const brazierPositions = [
    [-0.07, 0.03, 0.07], [0.07, 0.03, 0.07],
    [-0.07, 0.03, -0.07], [0.07, 0.03, -0.07],
  ];
  for (const [x, y, z] of brazierPositions) {
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.0045, 0.005, 10), darkStone);
    bowl.position.set(x, y + 0.0025, z);
    group.add(bowl);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0025, 0.012, 6), darkStone);
    stem.position.set(x, y - 0.006, z);
    group.add(stem);
    addFireSprite(group, new THREE.Vector3(x, y + 0.011, z), 0.014, fireList);
  }

  // Tiny conifers.
  for (let i = 0; i < 18; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.185 + Math.random() * 0.045;
    const tree = new THREE.Group();
    tree.position.set(Math.cos(angle) * radius, 0.034, Math.sin(angle) * radius);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.002, 0.01, 5), wood);
    trunk.position.y = 0.005;
    tree.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.024, 5), new THREE.MeshStandardMaterial({ color: 0x2d3b2a, roughness: 1, flatShading: true }));
    crown.position.y = 0.02;
    crown.castShadow = true;
    tree.add(crown);
    tree.scale.setScalar(0.8 + Math.random() * 0.7);
    group.add(tree);
  }

  // Dust motes.
  const dustCount = 60;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i += 1) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 0.34;
    dustPositions[i * 3 + 1] = 0.05 + Math.random() * 0.12;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 0.34;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({ color: 0xffe0a8, size: 0.0011, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  group.add(dust);

  addHotspots(group, epochData, result);
  result.labels = result.markers.map((marker) => marker.label);

  result.update = (dt, elapsed) => {
    sunRing.rotation.z += dt * 0.5;
    halo.material.opacity = 0.13 + Math.sin(elapsed * 1.7) * 0.04;
    for (const fire of fireList) {
      const pulse = 0.82 + Math.sin(elapsed * 9 + fire.phase) * 0.18;
      fire.sprite.scale.set(fire.baseScale * pulse, fire.baseScale * (1.1 + Math.sin(elapsed * 11 + fire.phase) * 0.15), 1);
      fire.sprite.material.opacity = 0.72 + Math.sin(elapsed * 13 + fire.phase) * 0.18;
    }
    for (const marker of result.markers) {
      marker.group.position.y = marker.baseY + Math.sin(elapsed * 2 + marker.phase) * 0.004;
      marker.ring.rotation.z += dt * 1.8;
      marker.ring.scale.setScalar(1 + Math.sin(elapsed * 3 + marker.phase) * 0.08);
    }
    const position = cloth.geometry.attributes.position;
    for (let i = 0; i < position.count; i += 1) {
      const y = position.getY(i);
      position.setZ(i, Math.sin(elapsed * 2.4 + y * 35) * 0.0018);
    }
    position.needsUpdate = true;
    const dustAttribute = dust.geometry.attributes.position;
    for (let i = 0; i < dustCount; i += 1) {
      dustAttribute.setY(i, 0.05 + ((dustAttribute.getY(i) + dt * 0.006 + i * 0.0001) % 0.12));
    }
    dustAttribute.needsUpdate = true;
  };

  return result;
}

// ------------------------------------------------------------ Medieval model

export function buildMedievalDiorama(epochData) {
  const result = { group: new THREE.Group(), hotspotMeshes: [], markers: [], labels: [], update: null };
  const group = result.group;
  const accent = epochData.accent || "#7fc7c2";

  const stone = new THREE.MeshStandardMaterial({ color: 0x7d8590, roughness: 0.95 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x4a515b, roughness: 0.96 });
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x252b35, roughness: 0.9, flatShading: true });
  const warm = new THREE.MeshBasicMaterial({ color: 0xffc978, transparent: true, opacity: 0.88 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 1 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xe8f0ff, roughness: 0.9 });

  const baseTop = new THREE.MeshStandardMaterial({ map: cobbleTexture(), roughness: 0.92, metalness: 0.02 });
  group.add(makeBase(0.24, baseTop, "BRAȘOV MEDIEVAL · MACHETĂ", accent));

  // Black Church.
  const church = new THREE.Group();
  church.position.set(-0.045, 0.018, -0.055);
  const nave = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.15), stone);
  nave.position.y = 0.03;
  nave.castShadow = true;
  nave.receiveShadow = true;
  church.add(nave);
  const naveRoof = makeGableRoof(0.1, 0.158, 0.03, 0x262a31);
  naveRoof.position.y = 0.06;
  naveRoof.castShadow = true;
  church.add(naveRoof);

  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.04), stone);
  tower.position.set(0, 0.065, 0.077);
  tower.castShadow = true;
  church.add(tower);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.027, 0.05, 4), roofMaterial);
  spire.position.set(0, 0.155, 0.077);
  spire.rotation.y = Math.PI / 4;
  spire.castShadow = true;
  church.add(spire);
  const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.0015, 0.016, 0.0015), new THREE.MeshStandardMaterial({ color: 0x2a2018 }));
  crossV.position.set(0, 0.185, 0.077);
  church.add(crossV);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.0015, 0.0015), new THREE.MeshStandardMaterial({ color: 0x2a2018 }));
  crossH.position.set(0, 0.188, 0.077);
  church.add(crossH);

  const roseFrame = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0012, 6, 24), darkStone);
  roseFrame.position.set(0, 0.1, 0.0972);
  church.add(roseFrame);
  const rose = new THREE.Mesh(new THREE.CircleGeometry(0.012, 24), warm);
  rose.position.set(0, 0.1, 0.0971);
  church.add(rose);

  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i += 1) {
      const window = gothicWindow(0.006, 0.024);
      window.position.set(side * 0.0452, 0.022, -0.045 + i * 0.03);
      window.rotation.y = side * Math.PI / 2;
      church.add(window);
    }
    for (let i = 0; i < 3; i += 1) {
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.042, 0.007), darkStone);
      buttress.position.set(side * 0.049, 0.021, -0.045 + i * 0.043);
      buttress.castShadow = true;
      church.add(buttress);
    }
  }
  for (let i = 0; i < 3; i += 1) {
    const window = gothicWindow(0.0055, 0.02);
    window.position.set(-0.016 + i * 0.016, 0.026, 0.097);
    church.add(window);
  }
  const portal = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.024, 0.003), darkStone);
  portal.position.set(0, 0.012, 0.098);
  church.add(portal);
  group.add(church);

  // Clock tower.
  const clockTower = new THREE.Group();
  clockTower.position.set(0.095, 0.018, -0.035);
  const clockBase = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.115, 0.038), stone);
  clockBase.position.y = 0.0575;
  clockBase.castShadow = true;
  clockTower.add(clockBase);
  const clockRoof = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.045, 4), roofMaterial);
  clockRoof.position.y = 0.1375;
  clockRoof.rotation.y = Math.PI / 4;
  clockRoof.castShadow = true;
  clockTower.add(clockRoof);
  const clockFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.012, 24),
    new THREE.MeshBasicMaterial({ map: clockTexture() }),
  );
  clockFace.position.set(0, 0.082, 0.0192);
  clockTower.add(clockFace);
  const clockFrame = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.001, 6, 24), darkStone);
  clockFrame.position.set(0, 0.082, 0.0194);
  clockTower.add(clockFrame);
  const clockHand = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.009, 0.0008), new THREE.MeshBasicMaterial({ color: 0x2a1c12 }));
  clockHand.position.set(0, 0.086, 0.0202);
  clockHand.geometry.translate(0, 0.0045, 0);
  clockTower.add(clockHand);
  for (let i = 0; i < 2; i += 1) {
    const window = gothicWindow(0.005, 0.014);
    window.position.set(-0.006 + i * 0.012, 0.026, 0.0192);
    clockTower.add(window);
  }
  group.add(clockTower);

  // Council House.
  const council = new THREE.Group();
  council.position.set(0.018, 0.018, 0.048);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.042, 0.055), stone);
  body.position.y = 0.021;
  body.castShadow = true;
  body.receiveShadow = true;
  council.add(body);
  const councilRoof = makeGableRoof(0.09, 0.06, 0.024, 0x2d3139);
  councilRoof.position.y = 0.042;
  councilRoof.castShadow = true;
  council.add(councilRoof);
  const towerSmall = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.055, 0.018), stone);
  towerSmall.position.set(0, 0.055, 0);
  council.add(towerSmall);
  const towerSmallRoof = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.024, 4), roofMaterial);
  towerSmallRoof.position.set(0, 0.094, 0);
  towerSmallRoof.rotation.y = Math.PI / 4;
  council.add(towerSmallRoof);
  for (let i = 0; i < 4; i += 1) {
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.002, 0.018, 6), stone);
    column.position.set(-0.032 + i * 0.021, 0.009, 0.029);
    council.add(column);
  }
  const arcade = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.003, 0.004), stone);
  arcade.position.set(0, 0.018, 0.029);
  council.add(arcade);
  for (let i = 0; i < 3; i += 1) {
    const window = gothicWindow(0.005, 0.012);
    window.position.set(-0.022 + i * 0.022, 0.026, 0.0278);
    council.add(window);
  }
  group.add(council);

  // Houses around the square.
  const houseColors = [0x8b6f4e, 0x6c7d76, 0x7d4f4a, 0xa58b62, 0x5c6a7a];
  const houses = [
    [-0.17, 0.12, 0.3, 1.0], [-0.195, -0.02, 1.2, 0.92], [-0.15, -0.17, 0.8, 1.0],
    [0.17, 0.14, -0.4, 1.0], [0.19, -0.12, 0.6, 0.95],
    [0.0, -0.2, 0.15, 0.86], [-0.06, 0.195, 0.1, 0.9],
  ];
  houses.forEach(([x, z, rotation, scale], index) => {
    const house = new THREE.Group();
    house.position.set(x, 0.018, z);
    house.rotation.y = rotation;
    const width = 0.034 + (index % 2) * 0.008;
    const depth = 0.028 + (index % 3) * 0.004;
    const height = 0.032 + (index % 3) * 0.006;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color: houseColors[index % houseColors.length], roughness: 0.92 }),
    );
    body.position.y = height / 2;
    body.castShadow = true;
    house.add(body);
    const roof = makeGableRoof(width + 0.006, depth + 0.006, 0.014, 0x2b2f37);
    roof.position.y = height;
    roof.castShadow = true;
    house.add(roof);
    for (let floor = 0; floor < 2; floor += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const window = new THREE.Mesh(new THREE.PlaneGeometry(0.004, 0.006), warm);
        window.position.set(i * 0.008, 0.008 + floor * 0.011, depth / 2 + 0.001);
        house.add(window);
      }
    }
    house.scale.setScalar(scale);
    group.add(house);
  });

  // Well.
  const well = new THREE.Group();
  well.position.set(0.0, 0.018, 0.125);
  const wellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 0.007, 10), stone);
  wellBase.position.y = 0.0035;
  well.add(wellBase);
  for (const x of [-0.006, 0.006]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.016, 0.0012), wood);
    post.position.set(x, 0.012, 0);
    well.add(post);
  }
  const wellRoof = makeGableRoof(0.018, 0.012, 0.006, 0x2b2f37);
  wellRoof.position.y = 0.02;
  well.add(wellRoof);
  group.add(well);

  // Torches and snow.
  const fireList = [];
  addFireSprite(group, new THREE.Vector3(-0.1, 0.06, 0.16), 0.012, fireList);
  addFireSprite(group, new THREE.Vector3(0.11, 0.06, 0.15), 0.012, fireList);
  addFireSprite(group, new THREE.Vector3(-0.15, 0.06, -0.04), 0.01, fireList);

  const snowCount = 260;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSpeeds = [];
  for (let i = 0; i < snowCount; i += 1) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 0.46;
    snowPositions[i * 3 + 1] = 0.02 + Math.random() * 0.24;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 0.46;
    snowSpeeds.push(0.008 + Math.random() * 0.018);
  }
  const snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));
  const snowPoints = new THREE.Points(
    snowGeometry,
    new THREE.PointsMaterial({ color: 0xe8f0ff, size: 0.0012, transparent: true, opacity: 0.78, depthWrite: false }),
  );
  group.add(snowPoints);

  addHotspots(group, epochData, result);
  result.labels = result.markers.map((marker) => marker.label);

  result.update = (dt, elapsed) => {
    for (const fire of fireList) {
      const pulse = 0.82 + Math.sin(elapsed * 9 + fire.phase) * 0.18;
      fire.sprite.scale.set(fire.baseScale * pulse, fire.baseScale * (1.1 + Math.sin(elapsed * 11 + fire.phase) * 0.15), 1);
      fire.sprite.material.opacity = 0.7 + Math.sin(elapsed * 13 + fire.phase) * 0.2;
    }
    for (const marker of result.markers) {
      marker.group.position.y = marker.baseY + Math.sin(elapsed * 2 + marker.phase) * 0.004;
      marker.ring.rotation.z += dt * 1.8;
      marker.ring.scale.setScalar(1 + Math.sin(elapsed * 3 + marker.phase) * 0.08);
    }
    clockHand.rotation.z = -elapsed * 0.18;
    const snowAttribute = snowPoints.geometry.attributes.position;
    for (let i = 0; i < snowCount; i += 1) {
      let y = snowAttribute.getY(i) - snowSpeeds[i] * dt;
      if (y < 0.018) y = 0.24;
      snowAttribute.setY(i, y);
    }
    snowAttribute.needsUpdate = true;
  };

  return result;
}

export function buildDiorama(epochId, epochData) {
  return epochId === "medieval" ? buildMedievalDiorama(epochData) : buildDaciaDiorama(epochData);
}

export function disposeDiorama(group) {
  group.traverse((object) => {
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
