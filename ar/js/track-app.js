import * as THREE from "three";
import { MindARThree } from "mindar-image-three";
import { AR_EPOCHS } from "./ar-data.js";
import { buildDiorama, disposeDiorama } from "./models.js";
import { RobotPanel } from "./robot-panel.js";

const $ = (id) => document.getElementById(id);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isInAppBrowser() {
  return /FBAN|FBAV|Instagram|Line\/|Twitter|MicroMessenger|CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);
}

const dom = {
  container: $("ar-container"),
  ui: $("track-ui"),
  startScreen: $("start-screen"),
  startButton: $("start-button"),
  quicklookLink: $("quicklook-link"),
  compatNote: $("compat-note"),
  secureNote: $("secure-note"),
  epochTabs: [...document.querySelectorAll(".epoch-tab")],
  modePill: $("mode-pill"),
  hint: $("hint"),
  hintText: $("hint-text"),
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
  helpButton: $("help-button"),
  helpSheet: $("help-sheet"),
  closeHelp: $("close-help"),
  toast: $("toast"),
  loading: $("loading"),
};

const params = new URLSearchParams(window.location.search);
const targetSrc = params.get("target") || "./targets/chronos-target.mind";

const state = {
  epoch: "dacia",
  found: false,
  started: false,
  welcomed: false,
  labels: true,
  autoRotate: false,
  scale: 1.3,
  result: null,
};

let mindarThree = null;
let renderer = null;
let scene = null;
let camera = null;
let anchor = null;
let baseGroup = null;
let modelRoot = null;
let clock = null;
let raycaster = null;
let pointer = null;
let pointerDown = null;
let robot = null;

const hemi = new THREE.HemisphereLight(0xfff1d8, 0x202a36, 1.45);
const keyLight = new THREE.DirectionalLight(0xffe0b0, 2.35);
keyLight.position.set(0.65, 1.3, 0.85);
const fillLight = new THREE.DirectionalLight(0x9ec7ff, 0.7);
fillLight.position.set(-0.8, 0.7, -0.4);
const warmLight = new THREE.PointLight(0xff9a48, 0.35, 1.3, 2);
warmLight.position.set(0, 0.2, 0.15);

let toastTimer = 0;

function toast(message, duration = 2800) {
  dom.toast.textContent = message;
  dom.toast.classList.add("is-visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => dom.toast.classList.remove("is-visible"), duration);
}

function setLoading(visible) {
  dom.loading.hidden = !visible;
}

function applyEpochAccent() {
  const data = AR_EPOCHS[state.epoch];
  document.documentElement.style.setProperty("--accent", data.accent);
  dom.epochTabs.forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.epoch === state.epoch);
  });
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
}

function applyScale() {
  if (!modelRoot || !state.result) return;
  modelRoot.scale.setScalar(state.scale);
  const inverse = 1 / state.scale;
  for (const label of state.result.labels) {
    label.scale.set(0.14 * inverse, 0.032 * inverse, 1);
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
  robot?.travel();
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
  if (!data || !modelRoot) return;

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
  applyScale();
  applyLabels();
  applyEpochAccent();
  modelRoot.visible = state.found;
}

function speak(text) {
  if (!("speechSynthesis" in window)) return;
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
  if (state.found) robot?.look();
}

function hideInfo() {
  dom.infoCard.hidden = true;
  stopSpeaking();
}

function updateHint(found) {
  state.found = found;
  dom.hint.hidden = found;
  dom.modePill.textContent = found ? "card detectat" : "caut cardul";
  dom.modePill.classList.toggle("is-live", found);
  if (found) {
    dom.hintText.textContent = "Card detectat. Atinge punctele luminoase.";
    window.clearTimeout(toastTimer);
    dom.toast.classList.remove("is-visible");
    if (!state.welcomed && state.started) {
      state.welcomed = true;
      window.setTimeout(() => robot?.look(), 900);
    }
  } else {
    dom.hintText.textContent = "Îndreaptă camera spre cardul CHRONOS.";
    if (state.started) robot?.stop();
  }
  if (modelRoot) modelRoot.visible = found;
}

function setupScene() {
  renderer = mindarThree.renderer;
  scene = mindarThree.scene;
  camera = mindarThree.camera;

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = false;

  scene.add(hemi, keyLight, fillLight, warmLight);

  anchor = mindarThree.addAnchor(0);
  baseGroup = new THREE.Group();
  baseGroup.rotation.x = Math.PI / 2;
  anchor.group.add(baseGroup);
  modelRoot = new THREE.Group();
  modelRoot.position.set(0, 0.02, 0);
  baseGroup.add(modelRoot);

  anchor.onTargetFound = () => {
    updateHint(true);
  };
  anchor.onTargetLost = () => {
    updateHint(false);
  };

  clock = new THREE.Clock();
  raycaster = new THREE.Raycaster();
  pointer = new THREE.Vector2();

  loadEpoch(state.epoch);
  modelRoot.visible = false;

  const canvas = renderer.domElement;
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (event) => {
    pointerDown = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!pointerDown) return;
    const moved = Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y);
    pointerDown = null;
    if (moved > 8 || !state.found || !state.result) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(state.result.hotspotMeshes, false);
    if (hits.length > 0) showInfo(hits[0].object.userData.hotspot);
  });

  let elapsed = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    if (state.result && state.result.update) state.result.update(dt, elapsed);
    if (state.autoRotate && state.found) modelRoot.rotation.y += dt * 0.22;
    renderer.render(scene, camera);
  });
}

async function startAR() {
  if (!window.isSecureContext) {
    toast("Camera necesită HTTPS. Deschide linkul securizat din instrucțiuni.");
    return;
  }

  setLoading(true);
  dom.startScreen.classList.add("is-hidden");
  try {
    mindarThree = new MindARThree({
      container: dom.container,
      imageTargetSrc: targetSrc,
      uiLoading: "no",
      uiScanning: "no",
      uiError: "no",
      maxTrack: 1,
      filterMinCF: 0.0001,
      filterBeta: 0.001,
      missTolerance: 5,
      warmupTolerance: 5,
    });

    setupScene();
    await mindarThree.start();

    state.started = true;
    state.welcomed = false;
    dom.bottomBar.hidden = false;
    dom.hint.hidden = false;
    dom.modePill.textContent = "caut cardul";
    dom.modePill.classList.add("is-live");
    toast("Îndreaptă camera spre cardul CHRONOS, de la 30–50 cm.");
  } catch (error) {
    console.error("MindAR start failed", error);
    cleanupAR();
    dom.startScreen.classList.remove("is-hidden");
    const message = String(error && error.name ? error.name : error);
    if (message.includes("NotAllowed") || message.includes("Permission")) {
      toast("Accesul la cameră a fost refuzat. Permite camera în Safari.");
    } else if (message.includes("NotFound")) {
      toast("Nu am găsit camera din spate.");
    } else {
      toast("AR-ul nu a pornit. Verifică HTTPS și permisiunea pentru cameră.");
    }
  } finally {
    setLoading(false);
  }
}

function cleanupAR() {
  if (renderer) renderer.setAnimationLoop(null);
  if (mindarThree && typeof mindarThree.stop === "function") {
    try {
      mindarThree.stop();
    } catch (error) {
      console.warn("MindAR stop failed", error);
    }
  }
  const video = dom.container.querySelector("video");
  if (video && video.srcObject) {
    for (const track of video.srcObject.getTracks()) track.stop();
    video.srcObject = null;
  }
  dom.container.replaceChildren();
  mindarThree = null;
  renderer = null;
  scene = null;
  camera = null;
  anchor = null;
  baseGroup = null;
  modelRoot = null;
  if (state.result) {
    disposeDiorama(state.result.group);
    state.result = null;
  }
  state.started = false;
  state.found = false;
  state.welcomed = false;
  clock = null;
}

function exitAR() {
  hideInfo();
  robot?.stop();
  cleanupAR();
  dom.bottomBar.hidden = true;
  dom.hint.hidden = true;
  dom.modePill.textContent = "card AR";
  dom.modePill.classList.remove("is-live");
  dom.startScreen.classList.remove("is-hidden");
  window.scrollTo(0, 0);
}

function rotateModel(delta) {
  if (!modelRoot) return;
  modelRoot.rotation.y += delta;
}

function resetModel() {
  if (!modelRoot) return;
  state.scale = 1.3;
  modelRoot.rotation.set(0, 0, 0);
  modelRoot.position.set(0, 0.02, 0);
  applyScale();
  toast("Machetă resetată.");
}

function bindUI() {
  dom.startButton.addEventListener("click", startAR);
  dom.exitButton.addEventListener("click", exitAR);
  dom.rotateLeft.addEventListener("click", () => rotateModel(-0.22));
  dom.rotateRight.addEventListener("click", () => rotateModel(0.22));
  dom.scaleDown.addEventListener("click", () => {
    state.scale = clamp(state.scale - 0.2, 0.8, 2.8);
    applyScale();
  });
  dom.scaleUp.addEventListener("click", () => {
    state.scale = clamp(state.scale + 0.2, 0.8, 2.8);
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
  dom.resetButton.addEventListener("click", resetModel);
  dom.closeInfo.addEventListener("click", hideInfo);
  dom.listenButton.addEventListener("click", () => {
    const data = AR_EPOCHS[state.epoch].hotspots[dom.infoTitle.dataset.id];
    if (data) speak(data.fact);
    else if (dom.infoFact.textContent) speak(dom.infoFact.textContent);
  });
  dom.helpButton.addEventListener("click", () => {
    dom.helpSheet.hidden = false;
  });
  dom.closeHelp.addEventListener("click", () => {
    dom.helpSheet.hidden = true;
  });
  dom.epochTabs.forEach((tab) => {
    tab.addEventListener("click", () => setEpoch(tab.dataset.epoch));
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!dom.infoCard.hidden) hideInfo();
      else if (!dom.helpSheet.hidden) dom.helpSheet.hidden = true;
      else if (state.started) exitAR();
    } else if (event.key === "r") {
      resetModel();
    }
  });
}

function updateCompatibility() {
  const secure = window.isSecureContext;
  dom.secureNote.hidden = secure;
  const ios = isIOS();
  const versionMatch = navigator.userAgent.match(/OS (\d+)[._]/);
  const iosMajor = versionMatch ? Number(versionMatch[1]) : 0;

  if (!secure) {
    dom.compatNote.textContent =
      "Camera și tracker-ul cer HTTPS. Deschide linkul securizat din instrucțiuni.";
    return;
  }

  if (ios && iosMajor >= 27) {
    // MindAR 1.2.5 can hit a WebKit shader-link regression on iOS 27. Keep it
    // available, but make Apple's native ARKit Quick Look the primary path.
    dom.quicklookLink.classList.remove("ghost-button");
    dom.quicklookLink.classList.add("primary-button");
    dom.startButton.classList.remove("primary-button");
    dom.startButton.classList.add("ghost-button");
    dom.compatNote.textContent =
      "iPhone · iOS 27: recomandat AR nativ Quick Look. MindAR poate avea " +
      "probleme WebGL pe iOS 27; încearcă și varianta cu card dacă vrei hotspot-uri.";
    return;
  }

  if (isInAppBrowser()) {
    dom.compatNote.textContent =
      "Deschide linkul în Safari, nu în browserul aplicației din care ai scanat codul. " +
      "MindAR are nevoie de camera Safari.";
  } else if (ios) {
    dom.compatNote.textContent =
      "iPhone 13 · Safari · HTTPS. Printează cardul la 100%, ține-l la 30–50 cm " +
      "și evită reflexiile. Dacă tracker-ul nu pornește, folosește AR nativ Quick Look.";
  }
}

function init() {
  bindUI();
  updateCompatibility();
  robot = new RobotPanel({
    container: document.getElementById("robot-mount"),
    base: new URLSearchParams(window.location.search).get("robot") || "/robot",
    onIntent: handleRobotIntent,
    onToast: (message) => toast(message),
  });
  dom.autorotateToggle.classList.toggle("is-active", state.autoRotate);
  dom.labelsToggle.classList.toggle("is-active", state.labels);
  dom.scaleLabel.textContent = `${Math.round(state.scale * 100)}%`;
}

init();

// Debug/integration hook used by the automated tracking test and by the
// CHRONOS hub if it wants to open a specific card state.
window.CHRONOS_TRACK = {
  get state() { return state; },
  get anchor() { return anchor; },
  get modelRoot() { return modelRoot; },
  get camera() { return camera; },
  showHotspot(id) { showInfo(id); },
  targetFound() { updateHint(true); },
  targetLost() { updateHint(false); },
  get robot() { return robot; },
};
