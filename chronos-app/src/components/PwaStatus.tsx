"use client";

import { useEffect, useState } from "react";
import { useOnlineStatus } from "@/lib/useOnlineStatus";

type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

export function PwaStatus() {
  const online = useOnlineStatus();
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    const installable = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", installable);
    const registerWorker = () => { void navigator.serviceWorker.register("/sw.js").catch(() => undefined); };
    if ("serviceWorker" in navigator) {
      if (document.readyState === "complete") registerWorker();
      else window.addEventListener("load", registerWorker, { once: true });
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", installable);
      window.removeEventListener("load", registerWorker);
      window.removeEventListener("load", registerWorker);
    };
  }, []);

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    await prompt.userChoice;
    setPrompt(null);
  }

  return (
    <>
      {!online ? <div className="offline-banner" role="status">Ești offline. Povestea text rămâne disponibilă pentru paginile deja vizitate; harta poate lipsi.</div> : null}
      {prompt ? <button className="install-app" onClick={install}>Instalează CHRONOS</button> : null}
    </>
  );
}
