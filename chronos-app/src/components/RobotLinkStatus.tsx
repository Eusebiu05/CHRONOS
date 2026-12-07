"use client";

import { useEffect, useRef, useState } from "react";
import type { RobotClient, RobotStatus } from "@/lib/robot/client";

const STATUS_TEXT: Record<RobotStatus, string> = {
  simulator: "Simulator local",
  connecting: "Se conectează la robot",
  connected: "Robot conectat",
  offline: "Robot indisponibil",
};

export function RobotLinkStatus({ robot, compact = false }: { robot: RobotClient; compact?: boolean }) {
  const [status, setStatus] = useState(robot.status);
  const [feedback, setFeedback] = useState("");
  const pendingId = useRef<string | null>(null);
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const stopStatus = robot.onStatus((next) => {
      setStatus(next);
      if (next === "offline" && pendingId.current) {
        pendingId.current = null;
        if (pendingTimer.current) clearTimeout(pendingTimer.current);
        pendingTimer.current = null;
        setFeedback("Conexiunea s-a pierdut înainte de confirmarea STOP.");
      }
    });
    const stopEvents = robot.onEvent((event) => {
      if (event.name === "ack" && event.args.id === pendingId.current) {
        pendingId.current = null;
        if (pendingTimer.current) clearTimeout(pendingTimer.current);
        pendingTimer.current = null;
        setFeedback("Oprire confirmată de robot.");
      }
    });
    return () => {
      stopStatus(); stopEvents();
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
    };
  }, [robot]);

  function stop() {
    setFeedback("");
    if (pendingTimer.current) clearTimeout(pendingTimer.current);
    const id = robot.send("stop");
    if (!id) {
      setFeedback("Comanda nu a fost trimisă. Verifică legătura cu robotul.");
    } else if (robot.kind === "simulator") {
      setFeedback("STOP înregistrat în simulator. Robotul fizic nu este conectat.");
    } else {
      pendingId.current = id;
      setFeedback("Oprire trimisă. Aștept confirmarea robotului.");
      pendingTimer.current = setTimeout(() => {
        if (pendingId.current !== id) return;
        pendingId.current = null;
        pendingTimer.current = null;
        setFeedback("Nu a sosit confirmarea STOP. Verifică robotul fizic.");
      }, 3000);
    }
  }

  const tone = status === "connected" ? "connected" : status === "simulator" ? "simulator" : "offline";
  const feedbackLabel = feedback.startsWith("Oprire confirmată") ? "STOP confirmat" : feedback.startsWith("Oprire trimis") ? "STOP trimis…" : feedback.startsWith("STOP înregistrat") ? "STOP simulat" : feedback.startsWith("Nu a sosit") || feedback.startsWith("Conexiunea") ? "STOP neverificat" : "";
  return (
    <div className={`robot-link robot-link--${tone}`}>
      <span className="robot-link__indicator" aria-hidden="true" />
      <span className="robot-link__label" role="status" aria-live="polite">
        {feedbackLabel || (compact ? status === "connected" ? "Robot online" : status === "simulator" ? "Simulator" : "Robot offline" : STATUS_TEXT[status])}
      </span>
      <button type="button" className="robot-stop" onClick={stop} disabled={robot.kind === "physical" && status !== "connected"}>
        STOP
      </button>
      <span className="sr-only">{feedback} {robot.kind === "physical" ? "Conexiune fizică prin WebSocket." : "Comenzile sunt doar simulate local; niciun robot fizic nu este conectat."}</span>
    </div>
  );
}
