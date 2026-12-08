"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

const BRIDGE = "http://127.0.0.1:8765";
type Command = "F" | "B" | "L" | "R" | "S";
type Intent = { command: Command; durationMs: number; explanation: string; source: "model" };
type BridgeStatus = {
  serialConnected: boolean;
  firmwareOnline: boolean;
  port: string | null;
  mode: "MANUAL" | "AI";
  controllerConnected: boolean;
  r1Held: boolean;
  armed: boolean;
  lastAck: { id: string; ok: boolean; message: string; at: number } | null;
  lastDone: { id: string; message: string; at: number } | null;
  maxDriveMs: number;
};

async function local(path: string, init?: RequestInit) {
  return fetch(`${BRIDGE}${path}`, { ...init, cache: "no-store", mode: "cors" });
}

export function RobotAIControl() {
  const [ports, setPorts] = useState<string[]>([]);
  const [port, setPort] = useState("");
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [request, setRequest] = useState("");
  const [intent, setIntent] = useState<Intent | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [portsResponse, statusResponse] = await Promise.all([local("/api/ports"), local("/api/status")]);
      if (portsResponse.ok) {
        const data = (await portsResponse.json()) as { ports?: string[] };
        const nextPorts = data.ports ?? [];
        setPorts(nextPorts);
        setPort((current) => current && nextPorts.includes(current) ? current : nextPorts.length === 1 ? nextPorts[0] : "");
      }
      if (statusResponse.ok) setStatus((await statusResponse.json()) as BridgeStatus);
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 500);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const authorized = Boolean(status?.serialConnected && status.firmwareOnline && status.controllerConnected && status.r1Held);
  const canExecute = Boolean(authorized && status?.mode === "AI" && status.armed);

  useEffect(() => {
    if (!canExecute) setIntent(null);
  }, [canExecute]);
  const connectionLabel = useMemo(() => {
    if (!status?.serialConnected) return "Bridge local indisponibil sau ESP32 neconectat";
    if (!status.firmwareOnline) return `Serial activ · astept firmware pe ${status.port ?? "USB"}`;
    if (!status.controllerConnected) return "ESP32 conectat · controller PS5 lipsa";
    if (!status.r1Held) return "Controller conectat · tine apasat R1 pentru autorizare";
    return status.mode === "AI" ? "Autorizare fizica activa · mod AI" : "Autorizare fizica activa · mod MANUAL";
  }, [status]);

  const post = async (path: string, body?: unknown) => {
    const response = await local(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const data = (await response.json()) as { ok?: boolean; error?: string; status?: BridgeStatus; message?: string };
    if (data.status) setStatus(data.status);
    if (!response.ok) throw new Error(data.error ?? "Comanda nu a fost confirmata de firmware.");
    return data;
  };

  const connect = async () => {
    if (!port) return;
    setBusy(true);
    try {
      await post("/api/connect", { port });
      setFeedback("Port serial deschis; astept confirmarea firmware-ului.");
      await refresh();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Conectarea seriala a esuat.");
    } finally {
      setBusy(false);
    }
  };

  const setMode = async (mode: "MANUAL" | "AI") => {
    setBusy(true);
    try {
      await post("/api/mode", { mode });
      setFeedback(`Firmware-ul a confirmat modul ${mode}.`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Schimbarea modului a esuat.");
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    try {
      await post("/api/stop");
      setFeedback("STOP confirmat de firmware.");
      setIntent(null);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "STOP nu a primit confirmare.");
    }
  };

  const interpret = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!request.trim() || busy) return;
    setBusy(true);
    setIntent(null);
    setFeedback("");
    try {
      const response = await fetch("/api/robot/intent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ request: request.trim() }),
      });
      const data = (await response.json()) as Intent | { error?: string };
      if (!response.ok || !("command" in data)) throw new Error("error" in data ? data.error : "Modelul nu a produs o comanda valida.");
      setIntent(data);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Serviciul AI nu este disponibil.");
    } finally {
      setBusy(false);
    }
  };

  const execute = async () => {
    if (!intent || !canExecute || intent.command === "S") return;
    setBusy(true);
    try {
      await post("/api/command", { command: intent.command, durationMs: intent.durationMs });
      setFeedback(`Comanda ${intent.command} a fost acceptata de firmware; impuls ${intent.durationMs} ms.`);
      setIntent(null);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Comanda nu a fost executata.");
    } finally {
      setBusy(false);
      await refresh();
    }
  };

  return (
    <section className="mt-6 rounded-sm border border-ochre/25 bg-ink-soft/60 p-4 text-plaster sm:p-5" aria-label="Control AI robot prin USB">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-ochre">Control AI · USB Serial 115200</p>
          <h2 className="mt-2 font-display text-xl font-light">Condu printr-o cerere</h2>
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-plaster/55">Modelul alege o singura comanda structurata. Fiecare deplasare are maximum {status?.maxDriveMs ?? 500} ms; viteza nu este reglabila.</p>
        </div>
        <button type="button" onClick={() => void stop()} className="min-h-11 rounded-sm bg-oxblood px-5 text-sm font-semibold text-plaster hover:bg-oxblood/80">STOP</button>
      </header>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${status?.serialConnected && status.firmwareOnline ? "bg-emerald-400" : "bg-ochre"}`} aria-hidden="true" />
        <span className="text-xs text-plaster/75" role="status">{connectionLabel}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="chronos-serial-port">Port ESP32</label>
        <select id="chronos-serial-port" value={port} onChange={(event) => setPort(event.target.value)} className="min-h-11 max-w-full rounded-sm border border-plaster/20 bg-ink px-3 text-xs text-plaster" disabled={Boolean(status?.serialConnected)}>
          <option value="">Selecteaza portul ESP32</option>
          {ports.map((candidate) => <option key={candidate} value={candidate}>{candidate}</option>)}
        </select>
        {status?.serialConnected ? (
          <button type="button" onClick={() => void post("/api/disconnect").then(() => setFeedback("Portul serial a fost inchis.")).catch((error: unknown) => setFeedback(error instanceof Error ? error.message : "Eroare seriala."))} className="min-h-11 rounded-sm border border-plaster/20 px-4 text-xs text-plaster/75">Deconecteaza</button>
        ) : (
          <button type="button" onClick={() => void connect()} disabled={!port || busy} className="min-h-11 rounded-sm border border-ochre/40 px-4 text-xs text-ochre disabled:opacity-40">Conecteaza</button>
        )}
        <button type="button" onClick={() => void setMode("MANUAL")} disabled={!status?.serialConnected || busy} aria-pressed={status?.mode === "MANUAL"} className="min-h-11 rounded-sm border border-plaster/20 px-4 text-xs aria-pressed:border-ochre aria-pressed:text-ochre disabled:opacity-40">MANUAL · PS5</button>
        <button type="button" onClick={() => void setMode("AI")} disabled={!authorized || busy} aria-pressed={status?.mode === "AI"} className="min-h-11 rounded-sm border border-plaster/20 px-4 text-xs aria-pressed:border-ochre aria-pressed:text-ochre disabled:opacity-40">AI · R1 autorizat</button>
      </div>

      <form className="mt-5 flex flex-col gap-2 sm:flex-row" onSubmit={(event) => void interpret(event)}>
        <label className="sr-only" htmlFor="chronos-ai-request">Comanda conversationala</label>
        <input id="chronos-ai-request" value={request} onChange={(event) => setRequest(event.target.value)} maxLength={500} placeholder="Ex.: Mergi putin inainte si opreste-te." className="min-h-12 min-w-0 flex-1 rounded-sm border border-plaster/15 bg-ink/70 px-3 text-sm text-plaster placeholder:text-plaster/35" />
        <button type="submit" disabled={busy || !request.trim() || !canExecute} className="min-h-12 rounded-sm bg-ochre px-5 text-sm font-medium text-ink disabled:opacity-40">{busy ? "Procesez…" : "Interpreteaza"}</button>
      </form>

      {intent ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-l-2 border-ochre px-3 py-2" role="status">
          <div>
            <p className="text-sm text-plaster">Propunere AI: <strong>{intent.command}</strong>{intent.command !== "S" ? ` · ${intent.durationMs} ms` : " · STOP"}</p>
            <p className="mt-1 text-xs text-plaster/55">{intent.explanation}</p>
          </div>
          {intent.command === "S" ? (
            <button type="button" onClick={() => void stop()} className="min-h-11 rounded-sm bg-oxblood px-4 text-xs text-plaster">Executa STOP</button>
          ) : (
            <button type="button" onClick={() => void execute()} disabled={!canExecute || busy} className="min-h-11 rounded-sm border border-ochre/50 px-4 text-xs text-ochre disabled:opacity-40">Executa impulsul</button>
          )}
        </div>
      ) : null}

      {feedback ? <p className="mt-3 text-xs text-plaster/65" role="status">{feedback}</p> : null}
      {status?.lastAck ? <p className="mt-2 text-[10px] text-plaster/40">Ultimul ACK {status.lastAck.ok ? "OK" : "ERR"} · {status.lastAck.message}</p> : null}
      {status?.lastDone ? <p className="mt-1 text-[10px] text-plaster/40">Executie terminata · {status.lastDone.message}</p> : null}
    </section>
  );
}
