import * as THREE from "three";

const BASE = new URL("../assets/textures/", import.meta.url);
const loader = new THREE.TextureLoader();
const cache = new Map();
const cloneCache = new Map();
let readyPromise = null;

const PRESETS = {
  stoneLight: {
    asset: "medieval_blocks_05",
    repeat: [2, 2],
    color: 0xffffff,
    fallback: 0xb7ad94,
    roughness: 0.92,
    normalScale: 1.0,
  },
  stoneDark: {
    asset: "castle_wall_varriation",
    repeat: [2, 2],
    color: 0xd8d0c4,
    fallback: 0x7a7468,
    roughness: 0.94,
    normalScale: 1.1,
  },
  limestone: {
    asset: "medieval_blocks_05",
    repeat: [1.5, 1.5],
    color: 0xe4d8bd,
    fallback: 0xc9bda2,
    roughness: 0.88,
    normalScale: 0.9,
  },
  cobble: {
    asset: "cobblestone_square",
    repeat: [3, 3],
    color: 0xffffff,
    fallback: 0x6d6a64,
    roughness: 0.96,
    normalScale: 1.2,
  },
  wood: {
    asset: "brown_planks_07",
    repeat: [2, 3],
    color: 0xd8b38e,
    fallback: 0x5a3f2b,
    roughness: 0.86,
    normalScale: 1.0,
  },
  darkWood: {
    asset: "old_planks_02",
    repeat: [2, 3],
    color: 0x9a7a5c,
    fallback: 0x3e2b20,
    roughness: 0.9,
    normalScale: 1.0,
  },
  roofTile: {
    asset: "clay_roof_tiles_02",
    repeat: [3, 2],
    color: 0xd8a08a,
    fallback: 0x8a4a3a,
    roughness: 0.9,
    normalScale: 1.2,
  },
  roofSlate: {
    asset: "grey_roof_tiles",
    repeat: [3, 2],
    color: 0xb8c0c8,
    fallback: 0x2c3038,
    roughness: 0.88,
    normalScale: 1.0,
  },
  plaster: {
    asset: "clay_plaster",
    repeat: [2, 2],
    color: 0xffffff,
    fallback: 0xcbb894,
    roughness: 0.93,
    normalScale: 0.8,
  },
  grass: {
    asset: "grass_ground",
    repeat: [3, 3],
    color: 0x9aa77a,
    fallback: 0x4b513c,
    roughness: 1.0,
    normalScale: 0.8,
  },
  snow: {
    asset: "snow_02",
    repeat: [3, 3],
    color: 0xffffff,
    fallback: 0xe8f0ff,
    roughness: 0.82,
    normalScale: 0.6,
  },
};

function textureUrl(asset, map) {
  return new URL(`${asset}/${map}.jpg`, BASE).href;
}

function loadOne(asset, map, anisotropy) {
  return new Promise((resolve) => {
    loader.load(
      textureUrl(asset, map),
      (texture) => {
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.colorSpace = map === "diffuse" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        texture.anisotropy = anisotropy;
        resolve(texture);
      },
      undefined,
      () => resolve(null),
    );
  });
}

export function loadTextures(renderer = null) {
  if (readyPromise) return readyPromise;

  const anisotropy = renderer
    ? Math.min(8, renderer.capabilities.getMaxAnisotropy())
    : 4;

  readyPromise = Promise.all(
    Object.entries(PRESETS).map(async ([key, preset]) => {
      const [diffuse, normal] = await Promise.all([
        loadOne(preset.asset, "diffuse", anisotropy),
        loadOne(preset.asset, "normal", anisotropy),
      ]);
      cache.set(key, { diffuse, normal });
    }),
  ).then(() => true);

  return readyPromise;
}

export function texturesReady() {
  return readyPromise || Promise.resolve(false);
}

function cloneTexture(texture, repeat, cacheKey) {
  if (!texture) return null;
  if (cloneCache.has(cacheKey)) return cloneCache.get(cacheKey);
  const clone = texture.clone();
  clone.needsUpdate = true;
  clone.wrapS = THREE.RepeatWrapping;
  clone.wrapT = THREE.RepeatWrapping;
  clone.repeat.set(repeat[0], repeat[1]);
  clone.userData.shared = true;
  cloneCache.set(cacheKey, clone);
  return clone;
}

export function material(key, options = {}) {
  const preset = PRESETS[key] || PRESETS.stoneLight;
  const set = cache.get(key) || {};
  const repeat = options.repeat || preset.repeat;
  const params = {
    color: options.color ?? preset.color,
    roughness: options.roughness ?? preset.roughness,
    metalness: options.metalness ?? 0.02,
    normalScale: new THREE.Vector2(
      options.normalScale ?? preset.normalScale,
      options.normalScale ?? preset.normalScale,
    ),
  };

  const repeatKey = `${repeat[0]}x${repeat[1]}`;
  if (set.diffuse && !options.noDiffuse) {
    params.map = cloneTexture(set.diffuse, repeat, `${key}:${repeatKey}:diffuse`);
  }
  if (set.normal) params.normalMap = cloneTexture(set.normal, repeat, `${key}:${repeatKey}:normal`);

  if (!params.map) params.color = options.color ?? preset.fallback;
  if (options.side !== undefined) params.side = options.side;
  if (options.transparent !== undefined) params.transparent = options.transparent;
  if (options.opacity !== undefined) params.opacity = options.opacity;
  if (options.emissive !== undefined) params.emissive = options.emissive;
  if (options.emissiveIntensity !== undefined) params.emissiveIntensity = options.emissiveIntensity;

  const result = new THREE.MeshStandardMaterial(params);
  result.userData.shared = true;
  return result;
}

export function hasTexture(key) {
  const set = cache.get(key);
  return Boolean(set && set.diffuse);
}
