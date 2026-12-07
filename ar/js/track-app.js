import * as THREE from "three";
import { MindARThree } from "mindar-image-three";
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
  arRail: $("ar-rail"),
  tourButton: $("tour-button"),
  photoButton: $("photo-button"),
  tourBanner: $("tour-banner"),
  tourProgress: $("tour-progress"),
  tourTitle: $("tour-title"),
  tourSubtitle: $("tour-subtitle"),
  tourNext: $("tour-next"),
  tourStop: $("tour-stop"),
  toast: $("toast"),
  loading: $("loading"),
};

const params = new URLSearchParams(window.location.search);
const targetSrc = params.get("target") || "./targets/chronos-target.mind";

const initialEpoch = new URLSearchParams(window.location.search).get("epoch");
const state = {
  epoch: initialEpoch && AR_EPOCHS[initialEpoch] ? initialEpoch : "dacia",
  found: false,
  started: false,
  welcomed: false,
  labels: true,
  autoRotate: false,
  scale: 1.3,
  result: null,
  tourActive: false,
  tourIndex: 0,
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
const ambientLight = new THREE.AmbientLight(0xffffff, 0.32);
const warmLight = new THREE.PointLight(0xff9a48, 0.35, 1.3, 2);
warmLight.position.set(0, 0.2, 0.15);
const lightTarget = new THREE.Object3D();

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
    keyLight.color.set(0xdfeaff);
    keyLight.intensity = 2.9;
    hemi.color.set(0xe4efff);
    hemi.groundColor.set(0x2b3340);
    hemi.intensity = 1.9;
    ambientLight.intensity = 0.55;
    warmLight.intensity = 0.08;
    if (renderer) renderer.toneMappingExposure = 1.2;
  } else {
    keyLight.color.set(0xffe0b0);
    keyLight.intensity = 2.0;
    hemi.color.set(0xfff1d8);
    hemi.groundColor.set(0x202a36);
    hemi.intensity = 1.45;
    ambientLight.intensity = 0.35;
    warmLight.intensity = 0.35;
    if (renderer) renderer.toneMappingExposure = 1.06;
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
  if (state.tourActive) stopTour(true);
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

const TOUR_STEPS = [
  {
    epoch: "dacia",
    hotspot: "sanctuary",
    title: "Sanctuarul circular",
    subtitle: "Inima sacră a Sarmizegetusei Regia",
  },
  {
    epoch: "dacia",
    hotspot: "tower",
    title: "Turnul de veghe",
    subtitle: "Ochii cetății dacice",
  },
  {
    epoch: "medieval",
    hotspot: "black_church",
    title: "Biserica Neagră",
    subtitle: "Goticul Brașovului medieval",
  },
  {
    epoch: "medieval",
    hotspot: "clock_tower",
    title: "Turnul cu ceas",
    subtitle: "Paznicul Pieței Sfatului",
  },
];

async function renderTourStep() {
  if (!state.tourActive) return;
  const step = TOUR_STEPS[state.tourIndex];
  if (!step) {
    stopTour(false);
    return;
  }
  dom.tourProgress.textContent = `${state.tourIndex + 1}/${TOUR_STEPS.length}`;
  dom.tourTitle.textContent = step.title;
  dom.tourSubtitle.textContent = step.subtitle;
  dom.tourNext.textContent = state.tourIndex === TOUR_STEPS.length - 1 ? "Închide" : "Următorul";

  if (step.epoch !== state.epoch) {
    loadEpoch(step.epoch);
    robot?.travel();
    await new Promise((resolve) => setTimeout(resolve, 750));
  }
  if (!state.tourActive) return;
  showInfo(step.hotspot);
}

function startTour() {
  if (!state.started) {
    toast("Pornește mai întâi AR-ul cu cardul.");
    return;
  }
  if (!state.found) {
    toast("Îndreaptă camera spre cardul CHRONOS.");
    return;
  }
  state.tourActive = true;
  state.tourIndex = 0;
  dom.tourBanner.hidden = false;
  robot?.closeSheet?.();
  hideInfo();
  renderTourStep();
}

function nextTour() {
  if (!state.tourActive) return;
  if (state.tourIndex >= TOUR_STEPS.length - 1) {
    stopTour(false);
    toast("Tur încheiat.");
    return;
  }
  state.tourIndex += 1;
  renderTourStep();
}

function stopTour(silent = true) {
  if (!state.tourActive && dom.tourBanner.hidden) return;
  state.tourActive = false;
  dom.tourBanner.hidden = true;
  hideInfo();
  robot?.stop();
  if (!silent) toast("Tur oprit.");
}

async function capturePhoto({ returnData = false } = {}) {
  if (!state.started || !renderer || !scene || !camera) {
    toast("AR-ul nu este pornit.");
    return null;
  }
  if (!state.found) {
    toast("Îndreaptă camera spre cardul CHRONOS.");
    return null;
  }
  const video = dom.container.querySelector("video");
  if (!video || video.readyState < 2) {
    toast("Camera nu este încă pregătită.");
    return null;
  }

  const width = Math.min(1800, Math.max(900, Math.round(window.innerWidth * 2)));
  const height = Math.round(width * (window.innerHeight / window.innerWidth));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const vScale = Math.max(width / vw, height / vh);
  const sw = width / vScale;
  const sh = height / vScale;
  ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, width, height);

  try {
    renderer.render(scene, camera);
  } catch (error) {
    console.warn("photo render failed", error);
  }
  const glCanvas = renderer.domElement;
  const cScale = Math.min(width / glCanvas.width, height / glCanvas.height);
  const cw = glCanvas.width * cScale;
  const ch = glCanvas.height * cScale;
  ctx.drawImage(glCanvas, (width - cw) / 2, (height - ch) / 2, cw, ch);

  const pad = Math.round(width * 0.022);
  ctx.fillStyle = "rgba(7, 11, 18, 0.76)";
  ctx.fillRect(0, height - pad * 3.2, width, pad * 3.2);
  ctx.fillStyle = "#f4ead4";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.round(pad * 0.82)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(`CHRONOS AR · ${AR_EPOCHS[state.epoch].place}`, pad, height - pad * 1.8);
  ctx.fillStyle = "#d8a64a";
  ctx.font = `500 ${Math.round(pad * 0.52)}px Georgia, "Times New Roman", serif`;
  ctx.fillText("machetă stilizată · 25h@USV", pad, height - pad * 0.75);

  if (returnData) return canvas.toDataURL("image/png");

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png", 0.95));
  if (!blob) {
    toast("Fotografia nu a putut fi generată.");
    return null;
  }
  const filename = `chronos-ar-${Date.now()}.png`;
  const file = new File([blob], filename, { type: "image/png" });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "CHRONOS AR" });
      toast("Fotografie partajată.");
      return null;
    } catch (error) {
      if (error && error.name === "AbortError") return null;
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast("Fotografie salvată.");
  return null;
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
  document.body.classList.add("info-open");
  speak(data.fact);
  if (state.found) robot?.look();
}

function hideInfo() {
  dom.infoCard.hidden = true;
  document.body.classList.remove("info-open");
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
    if (state.started) {
      if (state.tourActive) {
        stopTour(true);
        toast("Card pierdut. Tur oprit.");
      }
      robot?.stop();
    }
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
  renderer.toneMappingExposure = 1.06;

  scene.add(hemi, keyLight, fillLight, ambientLight, warmLight, lightTarget);
  keyLight.target = lightTarget;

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
    if (state.result && modelRoot) {
      const target = new THREE.Vector3();
      modelRoot.getWorldPosition(target);
      lightTarget.position.copy(target);
      lightTarget.updateMatrixWorld();
      keyLight.position.copy(camera.position);
    }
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

    await loadTextures(mindarThree.renderer);
    setupScene();
    await mindarThree.start();

    state.started = true;
    state.welcomed = false;
    dom.bottomBar.hidden = false;
    dom.arRail.hidden = false;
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
  state.tourActive = false;
  dom.tourBanner.hidden = true;
  dom.arRail.hidden = true;
  clock = null;
}

function exitAR() {
  stopTour(true);
  hideInfo();
  robot?.stop();
  cleanupAR();
  dom.arRail.hidden = true;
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
  dom.tourButton.addEventListener("click", () => {
    if (state.tourActive) stopTour(false);
    else startTour();
  });
  dom.tourNext.addEventListener("click", nextTour);
  dom.tourStop.addEventListener("click", () => stopTour(false));
  dom.photoButton.addEventListener("click", () => capturePhoto());
  dom.epochTabs.forEach((tab) => {
    tab.addEventListener("click", () => setEpoch(tab.dataset.epoch));
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (state.tourActive) stopTour(false);
      else if (!dom.infoCard.hidden) hideInfo();
      else if (!dom.helpSheet.hidden) dom.helpSheet.hidden = true;
      else if (state.started) exitAR();
    } else if (event.key === "r") {
      resetModel();
    } else if (event.key === "t") {
      if (state.tourActive) stopTour(false);
      else startTour();
    } else if (event.key === "n" && state.tourActive) {
      nextTour();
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
  startTour,
  stopTour,
  nextTour,
  capturePhoto,
  composePhoto: () => capturePhoto({ returnData: true }),
};
