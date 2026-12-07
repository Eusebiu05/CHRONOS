import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { AR_EPOCHS } from "./ar-data.js";
import { buildDiorama, disposeDiorama } from "./models.js";
import { RobotPanel } from "./robot-panel.js";
import { loadTextures } from "./texture-library.js";

const $ = (id) => document.getElementById(id);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isInAppBrowser() {
  return /FBAN|FBAV|Instagram|Line\/|Twitter|MicroMessenger|CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);
}

function shortestAngle(degrees) {
  return ((degrees + 180) % 360 + 360) % 360 - 180;
}

const dom = {
  canvas: $("ar-canvas"),
  video: $("camera-feed"),
  ui: $("ar-ui"),
  startScreen: $("start-screen"),
  startAr: $("start-ar"),
  startMarker: $("start-marker"),
  startQuicklook: $("start-quicklook"),
  startCamera: $("start-camera"),
  startPreview: $("start-preview"),
  compatNote: $("compat-note"),
  secureNote: $("secure-note"),
  epochTabs: [...document.querySelectorAll(".epoch-tab")],
  modePill: $("mode-pill"),
  helpButton: $("help-button"),
  helpSheet: $("help-sheet"),
  closeHelp: $("close-help"),
  hint: $("reticle-hint"),
  hintText: $("hint-text"),
  placementControls: $("placement-controls"),
  placeButton: $("place-button"),
  placeFrontButton: $("place-front-button"),
  bottomBar: $("bottom-bar"),
  rotateLeft: $("rotate-left"),
  rotateRight: $("rotate-right"),
  scaleDown: $("scale-down"),
  scaleUp: $("scale-up"),
  scaleLabel: $("scale-label"),
  labelsToggle: $("labels-toggle"),
  autorotateToggle: $("autorotate-toggle"),
  resetButton: $("reset-button"),
  exitButton: $("exit-button"),
  infoCard: $("info-card"),
  infoTitle: $("info-title"),
  infoFact: $("info-fact"),
  infoSource: $("info-source"),
  listenButton: $("listen-button"),
  closeInfo: $("close-info"),
  plaqueNote: $("plaque-note"),
  toast: $("toast"),
  loading: $("loading"),
};

const state = {
  mode: "start",
  epoch: "dacia",
  result: null,
  placed: true,
  labels: true,
  autoRotate: true,
  scale: 1,
  pointerDown: null,
  pointerStart: null,
  arSupported: false,
  pendingMode: null,
  xr: {
    session: null,
    hitSource: null,
    lastHitMatrix: null,
    controller: null,
    hitTestSupported: true,
  },
  robot: null,
  camera: {
    stream: null,
    alpha: 0,
    beta: 0,
    gamma: 0,
    originAlpha: 0,
    originBeta: 0,
    originGamma: 0,
    originReady: false,
    permission: "unknown",
    drag: 0,
    baseRotation: 0,
    orientationHandler: null,
  },
};

// ----------------------------------------------------------------- renderer

const renderer = new THREE.WebGLRenderer({
  canvas: dom.canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local");

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.01, 30);
camera.position.set(0.46, 0.4, 0.58);

const clock = new THREE.Clock();

const previewControls = new OrbitControls(camera, dom.canvas);
previewControls.enableDamping = true;
previewControls.dampingFactor = 0.07;
previewControls.enablePan = false;
previewControls.minDistance = 0.28;
previewControls.maxDistance = 1.4;
previewControls.maxPolarAngle = Math.PI * 0.49;
previewControls.target.set(0, 0.08, 0);
previewControls.enabled = false;

const hemi = new THREE.HemisphereLight(0xfff1d8, 0x202a36, 1.1);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight(0xffe0b0, 2.0);
keyLight.position.set(0.7, 1.4, 0.9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.left = -0.55;
keyLight.shadow.camera.right = 0.55;
keyLight.shadow.camera.top = 0.55;
keyLight.shadow.camera.bottom = -0.55;
keyLight.shadow.camera.near = 0.1;
keyLight.shadow.camera.far = 3;
keyLight.shadow.bias = -0.001;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x9ec7ff, 0.65);
fillLight.position.set(-0.8, 0.7, -0.5);
scene.add(fillLight);

const warmLight = new THREE.PointLight(0xff9a48, 0.35, 1.2, 2);
warmLight.position.set(0, 0.22, 0.15);
scene.add(warmLight);

const previewGround = new THREE.Mesh(
  new THREE.CircleGeometry(0.95, 64),
  new THREE.MeshStandardMaterial({ color: 0x10151d, roughness: 1, metalness: 0 }),
);
previewGround.rotation.x = -Math.PI / 2;
previewGround.position.y = -0.002;
previewGround.receiveShadow = true;
scene.add(previewGround);

const previewRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.94, 0.0025, 6, 96),
  new THREE.MeshBasicMaterial({ color: 0xd8a64a, transparent: true, opacity: 0.28 }),
);
previewRing.rotation.x = Math.PI / 2;
previewRing.position.y = -0.001;
scene.add(previewRing);

const modelRoot = new THREE.Group();
scene.add(modelRoot);

const reticle = new THREE.Group();
const reticleRing = new THREE.Mesh(
  new THREE.RingGeometry(0.034, 0.045, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xf0c069, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }),
);
reticle.add(reticleRing);
const reticleDot = new THREE.Mesh(
  new THREE.CircleGeometry(0.004, 16).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: 0.95, depthWrite: false }),
);
reticle.add(reticleDot);
reticle.visible = false;
scene.add(reticle);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const tempMatrix = new THREE.Matrix4();
const tempVector = new THREE.Vector3();

let toastTimer = 0;

// -------------------------------------------------------------------- utils

function getActiveCamera() {
  return renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
}

function setLoading(visible) {
  dom.loading.hidden = !visible;
}

function toast(message, duration = 2800) {
  dom.toast.textContent = message;
  dom.toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => dom.toast.classList.remove("is-visible"), duration);
}

function setModeUI(mode) {
  state.mode = mode;
  const bodyMode = mode === "start" ? "preview" : mode;
  document.body.className = `mode-${bodyMode}`;

  const xrPlaced = mode === "xr" && state.placed;
  dom.startScreen.classList.toggle("is-hidden", mode !== "start");
  dom.bottomBar.hidden = !(mode === "preview" || mode === "camera" || xrPlaced);
  dom.placementControls.hidden = !(mode === "xr" && !state.placed);
  dom.hint.hidden = !(mode === "xr" && !state.placed);
  dom.plaqueNote.hidden = mode === "start";

  dom.modePill.textContent =
    mode === "xr" ? "AR imersiv" :
    mode === "camera" ? "mod cameră" :
    mode === "preview" ? "previzualizare" : "pregătit";
  dom.modePill.classList.toggle("is-live", mode === "xr" || mode === "camera");

  previewControls.enabled = mode === "preview";
  previewGround.visible = mode === "preview" || mode === "start";
  previewRing.visible = mode === "preview" || mode === "start";
  const shadows = mode === "preview" || mode === "start";
  renderer.shadowMap.enabled = shadows;
  keyLight.castShadow = shadows;
}

function framingFactor() {
  const aspect = window.innerWidth / window.innerHeight;
  if (aspect < 0.62) return 1.85;
  if (aspect < 0.8) return 1.55;
  if (aspect < 1.1) return 1.2;
  return 1;
}

function cameraFramingFactor() {
  const aspect = window.innerWidth / window.innerHeight;
  return aspect < 0.8 ? 1.5 : 1;
}

function resetPreviewCamera() {
  const data = AR_EPOCHS[state.epoch];
  const factor = framingFactor();
  camera.position.set(
    data.startView.position[0] * factor,
    data.startView.position[1] * factor,
    data.startView.position[2] * factor,
  );
  previewControls.target.set(...data.startView.target);
  previewControls.update();
}

function applyEpochAccent() {
  const data = AR_EPOCHS[state.epoch];
  document.documentElement.style.setProperty("--accent", data.accent);
  if (state.epoch === "medieval") {
    keyLight.color.set(0xcfe2ff);
    hemi.color.set(0xdce9ff);
    hemi.groundColor.set(0x1e2430);
    warmLight.intensity = 0.06;
  } else {
    keyLight.color.set(0xffe0b0);
    hemi.color.set(0xfff1d8);
    hemi.groundColor.set(0x202a36);
    warmLight.intensity = 0.35;
  }
  dom.epochTabs.forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.epoch === state.epoch);
  });
}

function applyScale() {
  if (!state.result) return;
  state.result.group.scale.setScalar(state.scale);
  const inverse = 1 / state.scale;
  for (const label of state.result.labels) {
    label.scale.set(0.082 * inverse, 0.018 * inverse, 1);
  }
  dom.scaleLabel.textContent = `${Math.round(state.scale * 100)}%`;
}

function applyLabels() {
  if (!state.result) return;
  for (const label of state.result.labels) label.visible = state.labels;
  dom.labelsToggle.classList.toggle("is-active", state.labels);
}

function setEpoch(epoch) {
  if (!AR_EPOCHS[epoch] || epoch === state.epoch) return;
  loadEpoch(epoch);
  state.robot?.travel();
}

function handleRobotIntent(intent) {
  if (intent === "scene_dacia") {
    setEpoch("dacia");
    return;
  }
  if (intent === "scene_medieval") {
    setEpoch("medieval");
    return;
  }
  if (intent === "explain") {
    const first = Object.keys(AR_EPOCHS[state.epoch].hotspots)[0];
    if (first) showInfo(first);
  }
}

function loadEpoch(epoch) {
  const data = AR_EPOCHS[epoch];
  if (!data) return;

  const keepPlacement = state.mode === "xr" && state.placed;
  const savedPosition = modelRoot.position.clone();
  const savedRotation = modelRoot.rotation.y;

  hideInfo();
  if (state.result) {
    modelRoot.remove(state.result.group);
    disposeDiorama(state.result.group);
  }

  const result = buildDiorama(epoch, data);
  result.group.position.set(0, 0, 0);
  result.group.rotation.set(0, 0, 0);
  modelRoot.add(result.group);
  state.result = result;
  state.epoch = epoch;
  state.scale = 1;
  if (keepPlacement) {
    modelRoot.position.copy(savedPosition);
    modelRoot.rotation.set(0, savedRotation, 0);
  } else {
    modelRoot.rotation.set(0, 0, 0);
    modelRoot.position.set(0, 0, 0);
  }
  applyScale();
  applyLabels();
  applyEpochAccent();

  if (state.mode === "start" || state.mode === "preview") resetPreviewCamera();
  modelRoot.visible = state.mode !== "xr" || state.placed;
}

// --------------------------------------------------------------------- info

function speak(text) {
  if (!("speechSynthesis" in window)) {
    toast("Sinteza vocală nu este disponibilă în acest browser.");
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "ro-RO";
  utterance.rate = 0.95;
  utterance.pitch = 1;
  utterance.volume = 0.95;
  const voice = window.speechSynthesis
    .getVoices()
    .find((candidate) => candidate.lang && candidate.lang.toLowerCase().startsWith("ro"));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

function showInfo(id) {
  const data = AR_EPOCHS[state.epoch].hotspots[id];
  if (!data) return;
  dom.infoTitle.dataset.id = id;
  dom.infoTitle.textContent = data.label;
  dom.infoFact.textContent = data.fact;
  dom.infoSource.textContent = `Sursă: ${data.source.label}`;
  dom.infoSource.href = data.source.url;
  dom.infoCard.hidden = false;
  speak(data.fact);
  if (state.placed) state.robot?.look();
}

function hideInfo() {
  dom.infoCard.hidden = true;
  stopSpeaking();
}

// ------------------------------------------------------------------- picking

function pickHotspot(clientX, clientY) {
  if (!state.result) return null;
  const rect = dom.canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(state.result.hotspotMeshes, false);
  return hits.length > 0 ? hits[0].object.userData.hotspot : null;
}

function onPointerDown(event) {
  state.pointerDown = { x: event.clientX, y: event.clientY };
  state.pointerStart = { x: event.clientX, y: event.clientY };
  if (state.mode === "camera") {
    dom.canvas.setPointerCapture?.(event.pointerId);
  }
}

function onPointerMove(event) {
  if (state.mode === "camera" && state.pointerDown) {
    state.camera.drag += (event.clientX - state.pointerDown.x) * 0.012;
    state.pointerDown.x = event.clientX;
  }
}

function onPointerUp(event) {
  if (!state.pointerStart) return;
  const moved = Math.hypot(event.clientX - state.pointerStart.x, event.clientY - state.pointerStart.y);
  state.pointerDown = null;
  state.pointerStart = null;
  if (moved > 8) return;
  if (state.mode !== "preview" && state.mode !== "camera") return;
  const hotspot = pickHotspot(event.clientX, event.clientY);
  if (hotspot) showInfo(hotspot);
}

// --------------------------------------------------------------------- modes

function enterStartScreen() {
  state.robot?.stop();
  if (state.xr.session) {
    state.pendingMode = "start";
    state.xr.session.end();
    return;
  }
  stopCamera();
  hideInfo();
  state.placed = true;
  state.scale = 1;
  modelRoot.visible = true;
  modelRoot.position.set(0, 0, 0);
  modelRoot.rotation.set(0, 0, 0);
  if (state.result) applyScale();
  resetPreviewCamera();
  setModeUI("start");
}

function enterPreview() {
  state.robot?.stop();
  if (state.xr.session) {
    state.pendingMode = "preview";
    state.xr.session.end();
    return;
  }
  stopCamera();
  hideInfo();
  state.placed = true;
  modelRoot.visible = true;
  modelRoot.position.set(0, 0, 0);
  modelRoot.rotation.set(0, 0, 0);
  if (state.result) applyScale();
  resetPreviewCamera();
  setModeUI("preview");
}

function stopCamera() {
  if (state.camera.orientationHandler) {
    window.removeEventListener("deviceorientation", state.camera.orientationHandler);
    state.camera.orientationHandler = null;
  }
  if (state.camera.stream) {
    for (const track of state.camera.stream.getTracks()) track.stop();
    state.camera.stream = null;
  }
  dom.video.srcObject = null;
  state.camera.alpha = 0;
  state.camera.beta = 0;
  state.camera.gamma = 0;
  state.camera.originReady = false;
  state.camera.drag = 0;
  state.camera.baseRotation = 0;
  state.camera.permission = "unknown";
}

function setupOrientation() {
  if (state.camera.orientationHandler) return;
  const handler = (event) => {
    const alpha = typeof event.webkitCompassHeading === "number"
      ? event.webkitCompassHeading
      : event.alpha;
    const beta = event.beta;
    const gamma = event.gamma;
    if (alpha == null && beta == null && gamma == null) return;

    if (!state.camera.originReady) {
      state.camera.originAlpha = alpha ?? 0;
      state.camera.originBeta = beta ?? 0;
      state.camera.originGamma = gamma ?? 0;
      state.camera.originReady = true;
    }
    if (typeof alpha === "number") state.camera.alpha = alpha;
    if (typeof beta === "number") state.camera.beta = beta;
    if (typeof gamma === "number") state.camera.gamma = gamma;
  };
  window.addEventListener("deviceorientation", handler);
  state.camera.orientationHandler = handler;
}

async function startCamera() {
  if (!window.isSecureContext) {
    toast("Camera necesită HTTPS. Deschide linkul securizat din instrucțiuni.");
    return;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    toast("Camera nu este disponibilă în acest browser.");
    enterPreview();
    return;
  }

  setLoading(true);
  try {
    let orientationPermission = "unsupported";
    if (typeof DeviceOrientationEvent !== "undefined" &&
        typeof DeviceOrientationEvent.requestPermission === "function") {
      try {
        orientationPermission = await DeviceOrientationEvent.requestPermission();
      } catch {
        orientationPermission = "denied";
      }
    }
    state.camera.permission = orientationPermission;
    state.camera.originReady = false;

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    state.camera.stream = stream;
    dom.video.srcObject = stream;
    await dom.video.play();

    hideInfo();
    state.placed = true;
    modelRoot.visible = true;
    modelRoot.position.set(0, 0, 0);
    modelRoot.rotation.set(0, 0, 0);
    const factor = cameraFramingFactor();
    camera.position.set(0, 0.34 * factor, 0.8 * factor);
    camera.lookAt(0, 0.06, 0);
    if (state.result) applyScale();
    setupOrientation();
    setModeUI("camera");
    window.setTimeout(() => state.robot?.look(), 1200);
    if (state.camera.permission === "granted") {
      toast("Mod cameră + giroscop: întoarce telefonul pentru a privi macheta din jur.");
    } else if (state.camera.permission === "denied") {
      toast("Giroscopul nu a fost permis. Trage cu degetul pentru a roti macheta.");
    } else {
      toast("Mod cameră: macheta nu este ancorată pe plan. Trage pentru a roti.");
    }
  } catch (error) {
    console.warn("camera failed", error);
    toast("Camera nu a putut fi pornită. Îți arăt previzualizarea 3D.");
    enterPreview();
  } finally {
    setLoading(false);
  }
}

async function startXR() {
  if (!window.isSecureContext) {
    toast("WebXR necesită HTTPS. Deschide linkul securizat din instrucțiuni.");
    return;
  }
  if (!navigator.xr) {
    toast("WebXR nu este disponibil. Încearcă modul cameră sau previzualizarea 3D.");
    return;
  }

  setLoading(true);
  try {
    const session = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test"],
      optionalFeatures: ["dom-overlay", "light-estimation"],
      domOverlay: { root: dom.ui },
    });

    state.xr.session = session;
    state.xr.hitSource = null;
    state.xr.lastHitMatrix = null;
    state.xr.hitTestSupported = true;
    state.placed = false;
    modelRoot.visible = false;
    reticle.visible = false;
    dom.placeButton.disabled = true;
    dom.placeFrontButton.hidden = true;

    session.addEventListener("end", onSessionEnd);
    session.addEventListener("select", onXRSelect);
    await renderer.xr.setSession(session);

    try {
      const viewerSpace = await session.requestReferenceSpace("viewer");
      state.xr.hitSource = await session.requestHitTestSource({ space: viewerSpace });
    } catch (error) {
      console.warn("hit-test unavailable", error);
      state.xr.hitTestSupported = false;
      dom.placeFrontButton.hidden = false;
      dom.placeButton.disabled = true;
      toast("Hit-test indisponibil. Poți plasa macheta în față.");
    }

    const controller = renderer.xr.getController(0);
    controller.addEventListener("select", onControllerSelect);
    state.xr.controller = controller;
    scene.add(controller);

    setModeUI("xr");
    window.setTimeout(() => state.robot?.look(), 1200);
    toast("Mișcă telefonul până apare inelul auriu pe o suprafață.");
  } catch (error) {
    console.warn("XR session failed", error);
    dom.startScreen.classList.remove("is-hidden");
    const message = String(error && error.name ? error.name : error);
    if (message.includes("NotSupported") || message.includes("not supported")) {
      toast("AR imersiv nu este suportat pe acest dispozitiv. Folosește modul cameră.");
    } else if (message.includes("NotAllowed") || message.includes("Permission")) {
      toast("Accesul la AR a fost refuzat. Poți folosi modul cameră.");
    } else {
      toast("AR imersiv nu a pornit. Încearcă modul cameră.");
    }
  } finally {
    setLoading(false);
  }
}

function exitExperience() {
  hideInfo();
  if (state.xr.session) {
    state.pendingMode = "start";
    state.xr.session.end();
    return;
  }
  enterStartScreen();
}

function onSessionEnd() {
  state.robot?.stop();
  if (state.xr.controller) {
    scene.remove(state.xr.controller);
    state.xr.controller = null;
  }
  state.xr.session = null;
  state.xr.hitSource = null;
  state.xr.lastHitMatrix = null;
  reticle.visible = false;
  const pending = state.pendingMode;
  state.pendingMode = null;
  if (pending === "preview") enterPreview();
  else enterStartScreen();
}

function onXRSelect() {
  if (!state.placed) {
    if (state.xr.lastHitMatrix) placeAtMatrix(state.xr.lastHitMatrix);
    else if (!state.xr.hitTestSupported) placeInFront();
    else toast("Nu am găsit încă o suprafață. Mișcă telefonul încet.");
  }
}

function onControllerSelect() {
  if (!state.placed || !state.result) return;
  const controller = state.xr.controller;
  if (!controller) return;
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tempMatrix);
  const hits = raycaster.intersectObjects(state.result.hotspotMeshes, false);
  if (hits.length > 0) showInfo(hits[0].object.userData.hotspot);
}

function placeAtMatrix(matrix) {
  const position = new THREE.Vector3().setFromMatrixPosition(matrix);
  const cameraPosition = new THREE.Vector3();
  getActiveCamera().getWorldPosition(cameraPosition);

  modelRoot.position.copy(position);
  modelRoot.rotation.y = Math.atan2(cameraPosition.x - position.x, cameraPosition.z - position.z);
  modelRoot.visible = true;
  state.placed = true;
  reticle.visible = false;
  dom.placeButton.disabled = false;
  setModeUI("xr");
  toast("Machetă plasată. Atinge punctele luminoase.");
}

function placeInFront() {
  const cameraPosition = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const activeCamera = getActiveCamera();
  activeCamera.getWorldPosition(cameraPosition);
  activeCamera.getWorldDirection(direction);
  direction.y = 0;
  if (direction.lengthSq() < 0.001) direction.set(0, 0, -1);
  direction.normalize();

  const position = cameraPosition.clone().addScaledVector(direction, 0.6);
  position.y = Math.max(0, cameraPosition.y - 0.55);
  modelRoot.position.copy(position);
  modelRoot.rotation.y = Math.atan2(cameraPosition.x - position.x, cameraPosition.z - position.z);
  modelRoot.visible = true;
  state.placed = true;
  reticle.visible = false;
  setModeUI("xr");
  toast("Machetă plasată în față (mod demonstrativ).");
}

function rotateModel(delta) {
  if (state.mode === "camera") state.camera.baseRotation += delta;
  else modelRoot.rotation.y += delta;
}

function resetPlacement() {
  hideInfo();
  if (state.mode === "xr") {
    state.placed = false;
    modelRoot.visible = false;
    reticle.visible = false;
    dom.placeButton.disabled = true;
    setModeUI("xr");
    toast("Mișcă telefonul pentru a găsi o nouă suprafață.");
    return;
  }
  state.scale = 1;
  state.camera.baseRotation = 0;
  state.camera.drag = 0;
  if (state.mode === "camera") {
    state.camera.originAlpha = state.camera.alpha;
    state.camera.originBeta = state.camera.beta;
    state.camera.originGamma = state.camera.gamma;
    toast("Giroscop recentrat.");
  }
  modelRoot.position.set(0, 0, 0);
  modelRoot.rotation.set(0, 0, 0);
  if (state.result) applyScale();
  resetPreviewCamera();
}

// ------------------------------------------------------------------ XR loop

function updateXR() {
  if (state.mode !== "xr" || state.placed || !state.xr.hitSource) return;
  const frame = renderer.xr.getFrame();
  const referenceSpace = renderer.xr.getReferenceSpace();
  if (!frame || !referenceSpace) return;

  const results = frame.getHitTestResults(state.xr.hitSource);
  if (results.length > 0) {
    const pose = results[0].getPose(referenceSpace);
    if (pose) {
      state.xr.lastHitMatrix = new THREE.Matrix4().fromArray(pose.transform.matrix);
      reticle.position.setFromMatrixPosition(state.xr.lastHitMatrix);
      reticle.quaternion.setFromRotationMatrix(state.xr.lastHitMatrix);
      reticle.visible = true;
      dom.placeButton.disabled = false;
      return;
    }
  }
  reticle.visible = false;
  dom.placeButton.disabled = true;
}

function updateCameraMode() {
  if (state.mode !== "camera") return;

  const yaw = shortestAngle(state.camera.alpha - state.camera.originAlpha);
  const pitch = shortestAngle(state.camera.beta - state.camera.originBeta);
  const target = state.camera.baseRotation + state.camera.drag - THREE.MathUtils.degToRad(yaw);
  modelRoot.rotation.y = THREE.MathUtils.lerp(modelRoot.rotation.y, target, 0.09);

  const factor = cameraFramingFactor();
  const baseY = 0.34 * factor;
  const baseZ = 0.8 * factor;
  const pitchOffset = clamp(THREE.MathUtils.degToRad(pitch) * 0.12, -0.16, 0.16);
  camera.position.set(0, baseY + pitchOffset, baseZ);
  camera.lookAt(0, 0.06, 0);
}

function render() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  if (state.result && state.result.update) state.result.update(dt, elapsed);
  if (state.mode === "xr") updateXR();
  if (state.mode === "camera") updateCameraMode();
  if (state.mode === "preview") previewControls.update();

  if (state.autoRotate && state.placed && state.mode !== "camera") {
    modelRoot.rotation.y += dt * 0.16;
  }

  reticleRing.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.06);
  reticleDot.material.opacity = 0.7 + Math.sin(elapsed * 5) * 0.25;

  renderer.render(scene, camera);
}

// ---------------------------------------------------------------------- UI

function bindUI() {
  dom.epochTabs.forEach((tab) => {
    tab.addEventListener("click", () => setEpoch(tab.dataset.epoch));
  });

  dom.startAr.addEventListener("click", startXR);
  dom.startMarker.addEventListener("click", () => {
    window.location.href = "./track.html";
  });
  dom.startCamera.addEventListener("click", startCamera);
  dom.startPreview.addEventListener("click", enterPreview);
  dom.exitButton.addEventListener("click", exitExperience);

  dom.placeButton.addEventListener("click", () => {
    if (state.xr.lastHitMatrix) placeAtMatrix(state.xr.lastHitMatrix);
    else if (!state.xr.hitTestSupported) placeInFront();
    else toast("Îndreaptă telefonul spre o suprafață plană.");
  });
  dom.placeFrontButton.addEventListener("click", placeInFront);
  dom.resetButton.addEventListener("click", resetPlacement);

  dom.rotateLeft.addEventListener("click", () => rotateModel(-0.22));
  dom.rotateRight.addEventListener("click", () => rotateModel(0.22));

  dom.scaleDown.addEventListener("click", () => {
    state.scale = clamp(state.scale - 0.12, 0.55, 1.8);
    applyScale();
  });
  dom.scaleUp.addEventListener("click", () => {
    state.scale = clamp(state.scale + 0.12, 0.55, 1.8);
    applyScale();
  });

  dom.labelsToggle.addEventListener("click", () => {
    state.labels = !state.labels;
    applyLabels();
  });
  dom.autorotateToggle.addEventListener("click", () => {
    state.autoRotate = !state.autoRotate;
    dom.autorotateToggle.classList.toggle("is-active", state.autoRotate);
  });

  dom.helpButton.addEventListener("click", () => {
    dom.helpSheet.hidden = false;
  });
  dom.closeHelp.addEventListener("click", () => {
    dom.helpSheet.hidden = true;
  });

  dom.closeInfo.addEventListener("click", hideInfo);
  dom.listenButton.addEventListener("click", () => {
    const data = AR_EPOCHS[state.epoch].hotspots[dom.infoTitle.dataset.id];
    if (data) speak(data.fact);
    else if (dom.infoFact.textContent) speak(dom.infoFact.textContent);
  });

  dom.canvas.addEventListener("pointerdown", onPointerDown);
  dom.canvas.addEventListener("pointermove", onPointerMove);
  dom.canvas.addEventListener("pointerup", onPointerUp);
  dom.canvas.addEventListener("pointercancel", () => {
    state.pointerDown = null;
    state.pointerStart = null;
  });

  window.addEventListener("resize", () => {
    if (renderer.xr.isPresenting) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (state.mode === "start" || state.mode === "preview") {
      resetPreviewCamera();
    } else if (state.mode === "camera") {
      const factor = cameraFramingFactor();
      camera.position.set(0, 0.34 * factor, 0.8 * factor);
      camera.lookAt(0, 0.06, 0);
    }
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!dom.infoCard.hidden) hideInfo();
      else if (!dom.helpSheet.hidden) dom.helpSheet.hidden = true;
      else exitExperience();
    } else if (event.key === "r") {
      resetPlacement();
    } else if (event.key === "l") {
      state.labels = !state.labels;
      applyLabels();
    } else if (event.key === "+" || event.key === "=") {
      state.scale = clamp(state.scale + 0.1, 0.55, 1.8);
      applyScale();
    } else if (event.key === "-") {
      state.scale = clamp(state.scale - 0.1, 0.55, 1.8);
      applyScale();
    }
  });
}

function updateCompatibility() {
  const secure = window.isSecureContext;
  const ios = isIOS();
  dom.secureNote.hidden = secure;

  const cameraFallback = new URLSearchParams(window.location.search).get("fallback") === "camera";
  const versionMatch = navigator.userAgent.match(/OS (\d+)[._]/);
  const iosMajor = versionMatch ? Number(versionMatch[1]) : 0;

  if (ios && !cameraFallback) {
    dom.startAr.hidden = true;
    dom.startCamera.hidden = true;
    dom.startMarker.classList.remove("ghost-button");
    dom.startMarker.classList.add("primary-button");
    dom.startMarker.textContent = "Începe AR cu cardul";
    if (iosMajor >= 27) {
      dom.startMarker.classList.remove("primary-button");
      dom.startMarker.classList.add("ghost-button");
      dom.startMarker.textContent = "AR cu card (experimental)";
      dom.startQuicklook.hidden = false;
      dom.startQuicklook.classList.remove("ghost-button");
      dom.startQuicklook.classList.add("primary-button");
      dom.compatNote.textContent =
        "iOS 27: AR nativ Quick Look este recomandat (ARKit, fără WebGL). " +
        "Cardul cu MindAR poate avea probleme de shader pe iOS 27.";
    } else if (isInAppBrowser()) {
      dom.compatNote.textContent =
        "Pentru camera AR, deschide linkul în Safari (nu în browserul aplicației " +
        "din care ai scanat codul).";
    } else {
      dom.compatNote.textContent =
        "AR real cu urmărire de imagine: printează cardul, îndreaptă camera spre el " +
        "și macheta rămâne ancorată pe masă. WebXR imersiv este doar pe Android.";
    }
    if (!secure) {
      dom.compatNote.textContent =
        "Camera AR necesită HTTPS. Deschide linkul securizat din instrucțiuni; " +
        "previzualizarea 3D merge și fără.";
    }
    return;
  }

  if (ios && cameraFallback) {
    dom.startAr.hidden = true;
    dom.startMarker.hidden = true;
    dom.startCamera.classList.remove("ghost-button");
    dom.startCamera.classList.add("primary-button");
    dom.startCamera.textContent = "Mod cameră (fără ancorare)";
    dom.compatNote.textContent =
      "Fallback fără tracking: macheta plutește peste imagine. Pentru AR real, " +
      "deschide modul cu card.";
    return;
  }

  if (!secure) {
    dom.compatNote.textContent =
      "WebXR și camera necesită HTTPS. Deschide pagina prin linkul securizat " +
      "(vezi ar/README.md). Previzualizarea 3D funcționează și așa.";
  }

  if (!navigator.xr) {
    dom.arSupported = false;
    if (secure) {
      dom.compatNote.textContent =
        "Acest browser nu suportă WebXR. Folosește Chrome pe Android sau " +
        "modul cameră / previzualizarea 3D.";
    }
    return;
  }

  navigator.xr
    .isSessionSupported("immersive-ar")
    .then((supported) => {
      state.arSupported = supported;
      if (!secure) return;
      dom.compatNote.textContent = supported
        ? "AR imersiv disponibil: Chrome pe Android cu ARCore. iPhone folosește modul cameră."
        : "AR imersiv indisponibil pe acest dispozitiv. Încearcă modul cameră (iPhone) sau previzualizarea 3D.";
    })
    .catch(() => {
      state.arSupported = false;
    });
}

async function init() {
  bindUI();
  updateCompatibility();
  await loadTextures(renderer);
  state.robot = new RobotPanel({
    container: document.getElementById("robot-mount"),
    base: new URLSearchParams(window.location.search).get("robot") || "/robot",
    onIntent: handleRobotIntent,
    onToast: (message) => toast(message),
  });
  loadEpoch("dacia");
  state.mode = "start";
  state.placed = true;
  modelRoot.visible = true;
  resetPreviewCamera();
  setModeUI("start");
  applyLabels();
  dom.autorotateToggle.classList.toggle("is-active", state.autoRotate);
  dom.labelsToggle.classList.toggle("is-active", state.labels);
  renderer.setAnimationLoop(render);
}

init().catch((error) => {
  console.error("CHRONOS AR init failed", error);
  toast("Texturile AR nu s-au încărcat. Reîncarcă pagina.");
});

// Small integration hook: lets the CHRONOS hub (or a demo console) query the
// screen position of a hotspot and open its card without duplicating logic.
window.CHRONOS_AR = {
  get state() { return state; },
  hotspotScreenPosition(id) {
    if (!state.result) return null;
    const mesh = state.result.hotspotMeshes.find((item) => item.userData.hotspot === id);
    if (!mesh) return null;
    const position = new THREE.Vector3();
    mesh.getWorldPosition(position);
    position.project(camera);
    return {
      x: (position.x * 0.5 + 0.5) * window.innerWidth,
      y: (-position.y * 0.5 + 0.5) * window.innerHeight,
      visible: position.z < 1,
    };
  },
  showHotspot(id) { showInfo(id); },
  get robot() { return state.robot; },
  get rotation() { return modelRoot.rotation.y; },
  get camera() { return state.camera; },
};
