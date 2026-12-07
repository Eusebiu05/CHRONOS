import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

// Generates a low-poly monastery (walls + gable roof) with the fresco as texture.
// Walls: box 2 x 1.4 x 1.4, roof ridge at y = 1.95.

const root = resolve(process.cwd());
const texturePath = resolve(root, "public/media/voronet-fresce.jpg");
const outPath = resolve(root, "public/models/manastire.glb");
const texture = readFileSync(texturePath);

const walls = {
  positions: [
    [-1, 0, -0.7],
    [1, 0, -0.7],
    [1, 1.4, -0.7],
    [-1, 1.4, -0.7],
    [-1, 0, 0.7],
    [1, 0, 0.7],
    [1, 1.4, 0.7],
    [-1, 1.4, 0.7],
  ],
  uvs: [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ],
  indices: [
    0, 1, 2, 0, 2, 3, // back
    5, 4, 7, 5, 7, 6, // front
    1, 5, 6, 1, 6, 2, // right
    4, 0, 3, 4, 3, 7, // left
  ],
};

const roof = {
  positions: [
    [-1, 1.4, -0.7],
    [0, 1.95, -0.7],
    [0, 1.95, 0.7],
    [-1, 1.4, 0.7],
    [1, 1.4, -0.7],
    [1, 1.4, 0.7],
  ],
  uvs: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0],
    [0, 1],
  ],
  indices: [0, 1, 2, 0, 2, 3, 4, 5, 2, 4, 2, 1],
};


const wallsPos = new Float32Array(walls.positions.flat());
const wallsUv = new Float32Array(walls.uvs.flat());
const wallsIdx = new Uint16Array(walls.indices);
const roofPos = new Float32Array(roof.positions.flat());
const roofUv = new Float32Array(roof.uvs.flat());
const roofIdx = new Uint16Array(roof.indices);

const chunks = [];
let offset = 0;
const add = (buffer) => {
  const pad = (4 - (offset % 4)) % 4;
  if (pad) {
    chunks.push(Buffer.alloc(pad));
    offset += pad;
  }
  const view = { buffer: 0, byteOffset: offset, byteLength: buffer.length };
  chunks.push(buffer);
  offset += buffer.length;
  return view;
};

const wallsPosView = add(Buffer.from(wallsPos.buffer));
const wallsUvView = add(Buffer.from(wallsUv.buffer));
const wallsIdxView = add(Buffer.from(wallsIdx.buffer));
const roofPosView = add(Buffer.from(roofPos.buffer));
const roofUvView = add(Buffer.from(roofUv.buffer));
const roofIdxView = add(Buffer.from(roofIdx.buffer));
const textureView = add(texture);

const binary = Buffer.concat(chunks);

const gltf = {
  asset: { version: "2.0", generator: "chronos-glb" },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: "Manastire" }],
  meshes: [
    {
      name: "Manastire",
      primitives: [
        {
          attributes: { POSITION: 0, TEXCOORD_0: 1 },
          indices: 2,
          material: 0,
        },
        {
          attributes: { POSITION: 3, TEXCOORD_0: 4 },
          indices: 5,
          material: 1,
        },
      ],
    },
  ],
  materials: [
    {
      name: "Fresca",
      pbrMetallicRoughness: {
        baseColorTexture: { index: 0 },
        metallicFactor: 0,
        roughnessFactor: 0.9,
      },
      doubleSided: true,
    },
    {
      name: "Acoperis",
      pbrMetallicRoughness: {
        baseColorFactor: [0.16, 0.12, 0.1, 1],
        metallicFactor: 0,
        roughnessFactor: 0.95,
      },
      doubleSided: true,
    },
  ],
  textures: [{ sampler: 0, source: 0 }],
  samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
  images: [{ bufferView: 6, mimeType: "image/jpeg" }],
  buffers: [{ byteLength: binary.length }],
  bufferViews: [
    { ...wallsPosView, target: 34962 },
    { ...wallsUvView, target: 34962 },
    { ...wallsIdxView, target: 34963 },
    { ...roofPosView, target: 34962 },
    { ...roofUvView, target: 34962 },
    { ...roofIdxView, target: 34963 },
    textureView,
  ],
  accessors: [
    {
      bufferView: 0,
      componentType: 5126,
      count: 8,
      type: "VEC3",
      min: [-1, 0, -0.7],
      max: [1, 1.4, 0.7],
    },
    { bufferView: 1, componentType: 5126, count: 8, type: "VEC2" },
    { bufferView: 2, componentType: 5123, count: 24, type: "SCALAR" },
    {
      bufferView: 3,
      componentType: 5126,
      count: 6,
      type: "VEC3",
      min: [-1, 1.4, -0.7],
      max: [1, 1.95, 0.7],
    },
    { bufferView: 4, componentType: 5126, count: 6, type: "VEC2" },
    { bufferView: 5, componentType: 5123, count: 12, type: "SCALAR" },
  ],
};

const jsonBuffer = Buffer.from(JSON.stringify(gltf), "utf8");
const jsonPad = (4 - (jsonBuffer.length % 4)) % 4;
const jsonChunk = Buffer.concat([jsonBuffer, Buffer.alloc(jsonPad, 0x20)]);
const binChunk = Buffer.concat([binary, Buffer.alloc((4 - (binary.length % 4)) % 4, 0)]);

const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length;
const glb = Buffer.alloc(total);
let o = 0;
glb.write("glTF", o, "ascii");
o += 4;
glb.writeUInt32LE(2, o);
o += 4;
glb.writeUInt32LE(total, o);
o += 4;
glb.writeUInt32LE(jsonChunk.length, o);
o += 4;
glb.write("JSON", o, "ascii");
o += 4;
jsonChunk.copy(glb, o);
o += jsonChunk.length;
glb.writeUInt32LE(binChunk.length, o);
o += 4;
glb.write("BIN\0", o, "ascii");
o += 4;
binChunk.copy(glb, o);

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, glb);
console.log(`wrote ${outPath} (${(glb.length / 1024).toFixed(0)} KB)`);
