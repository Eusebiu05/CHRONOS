const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MODE_NAMES = {
  0: "idle",
  1: "manual PS2",
  2: "network",
  3: "e-stop",
};

export class RobotPanel {
  constructor({ container, base = null, onIntent = null, onToast = null } = {}) {
    this.container = container;
    this.base = (base || new URLSearchParams(window.location.search).get("robot") || "/robot").replace(/\/$/, "");
    this.onIntent = onIntent || (() => {});
    this.onToast = onToast;

    this.state = {
      reachable: false,
      status: null,
      esp: false,
      uno: false,
      estop: false,
      mock: false,
      open: false,
      listening: false,
      sequenceBusy: false,
      sequenceId: 0,
      lastError: "",
      lastCommand: "—",
    };

    this.pollTimer = 0;
    this.toastTimer = 0;
    this.pollInFlight = false;
    this.render();
    this.bind();
    this.poll();
  }

  render() {
    this.container.innerHTML = `
      <div class="robot-fab" data-robot-fab role="button" tabindex="0" aria-label="Deschide controlul robotului">
        <span class="robot-dot" data-robot-dot></span>
        <span data-robot-fab-label>Robot</span>
      </div>
      <div class="robot-sheet" data-robot-sheet hidden>
        <div class="robot-sheet-head">
          <div class="robot-title">
            <span class="robot-dot" data-robot-dot></span>
            <div>
              <strong data-robot-status>Robot deconectat</strong>
              <span data-robot-detail>Bridge-ul HTTPS nu răspunde încă.</span>
            </div>
          </div>
          <button type="button" class="robot-icon" data-robot-close aria-label="Închide">×</button>
        </div>
        <div class="robot-sheet-body">
          <div class="robot-telemetry">
            <span data-robot-battery>Baterie —</span>
            <span data-robot-mode>Mod —</span>
            <span data-robot-c5>C5 —</span>
          </div>

          <div class="robot-estop" data-robot-estop hidden>
            <strong>E-STOP activ.</strong> Mișcarea este blocată până la reset.
            <button type="button" data-robot-reset>Resetează</button>
          </div>

          <div class="robot-pad" aria-label="Control robot">
            <span></span>
            <button type="button" data-robot-action="forward" class="robot-pad-button up">
              ↑<small>înainte</small>
            </button>
            <span></span>
            <button type="button" data-robot-action="left" class="robot-pad-button left">
              ←<small>stânga</small>
            </button>
            <button type="button" data-robot-action="stop" class="robot-pad-button stop">
              ■<small>stop</small>
            </button>
            <button type="button" data-robot-action="right" class="robot-pad-button right">
              →<small>dreapta</small>
            </button>
            <span></span>
            <button type="button" data-robot-action="backward" class="robot-pad-button down">
              ↓<small>înapoi</small>
            </button>
            <span></span>
          </div>

          <div class="robot-row">
            <button type="button" data-robot-action="turn_left" class="robot-secondary">↺ rotește</button>
            <button type="button" data-robot-action="turn_right" class="robot-secondary">↻ rotește</button>
            <button type="button" data-robot-action="look" class="robot-secondary">◉ privește</button>
            <button type="button" data-robot-action="travel" class="robot-secondary">✧ călătorește</button>
          </div>

          <div class="robot-voice-row">
            <button type="button" class="robot-mic" data-robot-mic>🎙 Comandă vocală</button>
            <form class="robot-form" data-robot-form>
              <input data-robot-input placeholder="ex: mergi înainte" autocomplete="off" />
              <button type="submit">Trimite</button>
            </form>
          </div>

          <div class="robot-row robot-row--footer">
            <button type="button" class="robot-secondary" data-robot-connect>Reconectează</button>
            <button type="button" class="robot-secondary" data-robot-reset>Reset e-stop</button>
            <span class="robot-last" data-robot-last>ultima comandă: —</span>
          </div>

          <p class="robot-hint">
            Comenzile trec prin bridge-ul HTTPS către ESP32. Dacă linkul cade,
            UNO-ul oprește motoarele automat după 600 ms.
          </p>
        </div>
      </div>
    `;

    this.fab = this.container.querySelector("[data-robot-fab]");
    this.sheet = this.container.querySelector("[data-robot-sheet]");
    this.dots = [...this.container.querySelectorAll("[data-robot-dot]")];
    this.statusEl = this.container.querySelector("[data-robot-status]");
    this.detailEl = this.container.querySelector("[data-robot-detail]");
    this.batteryEl = this.container.querySelector("[data-robot-battery]");
    this.modeEl = this.container.querySelector("[data-robot-mode]");
    this.c5El = this.container.querySelector("[data-robot-c5]");
    this.estopEl = this.container.querySelector("[data-robot-estop]");
    this.lastEl = this.container.querySelector("[data-robot-last]");
    this.micButton = this.container.querySelector("[data-robot-mic]");
    this.input = this.container.querySelector("[data-robot-input]");
    this.actionButtons = [...this.container.querySelectorAll("[data-robot-action]")];
    this.resetButtons = [...this.container.querySelectorAll("[data-robot-reset]")];
    this.connectButton = this.container.querySelector("[data-robot-connect]");
    this.fabLabel = this.container.querySelector("[data-robot-fab-label]");
  }

  bind() {
    this.fab.addEventListener("click", () => this.toggleSheet());
    this.fab.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        this.toggleSheet();
      }
    });
    this.container.querySelector("[data-robot-close]").addEventListener("click", () => this.closeSheet());

    for (const button of this.actionButtons) {
      button.addEventListener("click", () => this.handleAction(button.dataset.robotAction));
    }
    for (const button of this.resetButtons) {
      button.addEventListener("click", () => this.resetEstop());
    }
    this.connectButton.addEventListener("click", () => this.connect());

    this.micButton.addEventListener("click", () => this.startVoice());

    this.container.querySelector("[data-robot-form]").addEventListener("submit", (event) => {
      event.preventDefault();
      const text = this.input.value.trim();
      if (!text) return;
      this.input.value = "";
      this.askIntent(text);
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.stop();
    });
    window.addEventListener("pagehide", () => this.stop());
  }

  toggleSheet() {
    if (this.state.open) this.closeSheet();
    else this.openSheet();
  }

  openSheet() {
    this.state.open = true;
    this.sheet.hidden = false;
    this.fab.setAttribute("aria-expanded", "true");
  }

  closeSheet() {
    this.state.open = false;
    this.sheet.hidden = true;
    this.fab.setAttribute("aria-expanded", "false");
  }

  async request(path, options = {}, timeout = 4500) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(`${this.base}/${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {}),
        },
      });
      const text = await response.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }
      if (!response.ok) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      return data;
    } finally {
      window.clearTimeout(timer);
    }
  }

  async poll() {
    if (this.pollInFlight) return;
    this.pollInFlight = true;
    try {
      const status = await this.request("status", { method: "GET" }, 3500);
      this.applyStatus(status);
    } catch (error) {
      this.applyOffline(error);
    } finally {
      this.pollInFlight = false;
      window.clearTimeout(this.pollTimer);
      this.pollTimer = window.setTimeout(() => this.poll(), this.state.reachable ? 1200 : 2600);
    }
  }

  applyStatus(status) {
    const uno = status.uno || {};
    const c5 = status.c5 || {};
    this.state.reachable = true;
    this.state.status = status;
    this.state.esp = true;
    this.state.uno = Boolean(uno.online);
    this.state.estop = Boolean(uno.estop);
    this.state.mock = Boolean(status.mock);
    this.state.lastError = "";

    const battery = Number(uno.battery_mv || 0);
    const confidence = Number(c5.confidence || 0);
    const mode = Number(uno.mode || 0);
    const online = this.state.uno;
    const dotClass = this.state.estop ? "estop" : this.state.mock ? "mock" : online ? "online" : "warn";

    for (const dot of this.dots) {
      dot.className = `robot-dot ${dotClass}`;
    }

    this.statusEl.textContent = this.state.estop
      ? "Robot în E-STOP"
      : this.state.mock
        ? "Robot demo (mock)"
        : online
          ? "Robot online"
          : "ESP32 online · UNO offline";

    this.detailEl.textContent = this.state.estop
      ? "Apasă reset sau SELECT/START pe pad."
      : online
        ? `Link sigur · mod ${MODE_NAMES[mode] || mode}`
        : "Bridge-ul funcționează, dar UNO nu răspunde pe UART.";

    this.batteryEl.textContent = battery > 1000 ? `Baterie ${(battery / 1000).toFixed(2)} V` : "Baterie —";
    this.modeEl.textContent = `Mod ${MODE_NAMES[mode] || mode} · ${uno.vx || 0}/${uno.vy || 0}/${uno.w || 0}`;
    this.c5El.textContent = c5.online
      ? `C5: ${c5.last_intent || "—"} ${confidence > 0 ? confidence.toFixed(2) : ""}`
      : "C5 offline";

    this.estopEl.hidden = !this.state.estop;
    this.fab.classList.toggle("is-online", online && !this.state.estop);
    this.fab.classList.toggle("is-estop", this.state.estop);
    this.fabLabel.textContent = this.state.estop ? "E-STOP" : this.state.mock ? "Robot demo" : "Robot";
    this.updateControls();
  }

  applyOffline(error) {
    this.state.reachable = false;
    this.state.esp = false;
    this.state.uno = false;
    this.state.estop = false;
    this.state.mock = false;
    this.state.lastError = String(error && error.message ? error.message : error);
    for (const dot of this.dots) dot.className = "robot-dot offline";
    this.statusEl.textContent = "Robot deconectat";
    this.detailEl.textContent =
      this.state.lastError.includes("503")
        ? "Bridge dezactivat: pornește serve_ar.py cu --robot-url."
        : "Pornește ESP32-ul și verifică adresa din --robot-url.";
    this.batteryEl.textContent = "Baterie —";
    this.modeEl.textContent = "Mod —";
    this.c5El.textContent = "C5 —";
    this.estopEl.hidden = true;
    this.fab.classList.remove("is-online", "is-estop");
    this.fabLabel.textContent = "Robot";
    this.updateControls();
  }

  updateControls() {
    const canMove = this.state.reachable && this.state.uno && !this.state.estop;
    for (const button of this.actionButtons) {
      button.disabled = !canMove && button.dataset.robotAction !== "stop";
    }
    const stopButton = this.actionButtons.find((button) => button.dataset.robotAction === "stop");
    if (stopButton) stopButton.disabled = !this.state.reachable;
    for (const button of this.resetButtons) button.disabled = !this.state.estop;
    this.connectButton.disabled = false;
    this.micButton.disabled = !this.state.reachable;
  }

  note(command) {
    this.state.lastCommand = command;
    this.lastEl.textContent = `ultima comandă: ${command}`;
  }

  async connect() {
    await this.poll();
    if (this.state.reachable) {
      this.toast(this.state.mock ? "Bridge mock conectat." : "Robot conectat.");
      this.openSheet();
    } else {
      this.toast("Robotul nu răspunde. Verifică ESP32-ul și --robot-url.");
    }
  }

  async sendMove(vx, vy, w, ms, label) {
    if (!this.state.reachable || !this.state.uno || this.state.estop) {
      this.toast(this.state.estop ? "E-stop activ." : "Robotul nu este online.");
      return false;
    }
    try {
      await this.request("robot", {
        method: "POST",
        body: JSON.stringify({ vx, vy, w, ms }),
      });
      this.note(label);
      return true;
    } catch (error) {
      this.toast(`Comanda a eșuat: ${error.message}`);
      return false;
    }
  }

  async handleAction(action) {
    switch (action) {
      case "forward":
        await this.sendMove(620, 0, 0, 800, "înainte");
        break;
      case "backward":
        await this.sendMove(-460, 0, 0, 700, "înapoi");
        break;
      case "left":
        await this.sendMove(0, -520, 0, 700, "la stânga");
        break;
      case "right":
        await this.sendMove(0, 520, 0, 700, "la dreapta");
        break;
      case "turn_left":
        await this.sendMove(0, 0, -560, 620, "rotire stânga");
        break;
      case "turn_right":
        await this.sendMove(0, 0, 560, 620, "rotire dreapta");
        break;
      case "stop":
        await this.stop();
        break;
      case "look":
        await this.look();
        break;
      case "travel":
        await this.travel();
        break;
      default:
        break;
    }
  }

  async stop() {
    this.state.sequenceId += 1;
    this.state.sequenceBusy = false;
    if (!this.state.reachable) return;
    try {
      await this.request("stop", { method: "POST", body: "{}" });
      this.note("stop");
    } catch {
      // The UNO watchdog stops the motors after 600 ms anyway.
    }
  }

  async resetEstop() {
    this.state.sequenceId += 1;
    this.state.sequenceBusy = false;
    if (!this.state.reachable) return;
    try {
      await this.request("reset", { method: "POST", body: "{}" });
      this.toast("E-stop resetat.");
      await this.poll();
    } catch (error) {
      this.toast(`Reset eșuat: ${error.message}`);
    }
  }

  async sequence(steps, label) {
    if (this.state.sequenceBusy || !this.state.reachable || !this.state.uno || this.state.estop) return;
    this.state.sequenceBusy = true;
    const sequenceId = ++this.state.sequenceId;
    try {
      for (const step of steps) {
        if (sequenceId !== this.state.sequenceId) break;
        const ok = await this.sendMove(step.vx, step.vy, step.w, step.ms, step.label || label);
        if (!ok) break;
        await sleep(step.ms + 180);
      }
      if (sequenceId === this.state.sequenceId) await this.stop();
    } finally {
      if (sequenceId === this.state.sequenceId) this.state.sequenceBusy = false;
    }
  }

  async look() {
    await this.sequence(
      [
        { vx: 0, vy: 0, w: -430, ms: 380, label: "privește stânga" },
        { vx: 0, vy: 0, w: 430, ms: 380, label: "privește dreapta" },
      ],
      "privește",
    );
  }

  async travel() {
    await this.sequence(
      [
        { vx: 380, vy: 0, w: 0, ms: 360, label: "călătorește · înainte" },
        { vx: -300, vy: 0, w: 0, ms: 360, label: "călătorește · înapoi" },
        { vx: 0, vy: 0, w: 520, ms: 520, label: "călătorește · rotire" },
      ],
      "călătorește",
    );
  }

  async askIntent(text) {
    if (!this.state.reachable) {
      this.toast("Robotul nu este online.");
      return;
    }
    this.note(`„${text}”`);
    try {
      const result = await this.request("intent", {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      const intent = result.intent || "unknown";
      const confidence = Number(result.confidence || 0);
      this.c5El.textContent = `C5: ${intent} ${confidence.toFixed(2)}`;
      await this.executeIntent(intent, confidence);
    } catch (error) {
      this.toast(`Nu am putut trimite comanda: ${error.message}`);
    }
  }

  async executeIntent(intent, confidence) {
    switch (intent) {
      case "forward":
        await this.sendMove(620, 0, 0, 850, "înainte (voce)");
        break;
      case "backward":
        await this.sendMove(-460, 0, 0, 750, "înapoi (voce)");
        break;
      case "strafe_left":
        await this.sendMove(0, -520, 0, 750, "la stânga (voce)");
        break;
      case "strafe_right":
        await this.sendMove(0, 520, 0, 750, "la dreapta (voce)");
        break;
      case "turn_left":
        await this.sendMove(0, 0, -560, 650, "rotire stânga (voce)");
        break;
      case "turn_right":
        await this.sendMove(0, 0, 560, 650, "rotire dreapta (voce)");
        break;
      case "stop":
        await this.stop();
        break;
      case "scene_dacia":
      case "scene_medieval":
      case "explain":
        this.onIntent(intent, confidence);
        break;
      case "greet":
        this.toast("CHRONOS: Salut! Sunt gata să pornim.");
        break;
      default:
        this.toast("Nu am înțeles comanda. Încearcă „mergi înainte” sau „oprește”.");
        break;
    }
  }

  startVoice() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      this.toast("Reconnașterea vocală nu este disponibilă. Scrie comanda în câmp.");
      this.input.focus();
      return;
    }
    if (this.state.listening) return;

    const recognition = new Recognition();
    recognition.lang = "ro-RO";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    this.state.listening = true;
    this.micButton.classList.add("is-listening");
    this.micButton.textContent = "● ascult…";

    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript;
      this.input.value = text;
      this.askIntent(text);
    };
    recognition.onerror = (event) => {
      this.toast(`Microfon: ${event.error || "eroare"}. Poți scrie comanda.`);
    };
    recognition.onend = () => {
      this.state.listening = false;
      this.micButton.classList.remove("is-listening");
      this.micButton.textContent = "🎙 Comandă vocală";
    };

    try {
      recognition.start();
    } catch (error) {
      this.state.listening = false;
      this.micButton.classList.remove("is-listening");
      this.micButton.textContent = "🎙 Comandă vocală";
      this.toast("Microfonul nu a pornit. Scrie comanda în câmp.");
    }
  }

  toast(message) {
    if (this.onToast) {
      this.onToast(message);
      return;
    }
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2800);
  }
}
