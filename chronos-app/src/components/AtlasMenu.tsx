"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import styles from "./AtlasMenu.module.css";

export function AtlasMenu({ destination }: { destination: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const previousOverflow = useRef("");
  function close() {
    dialog.current?.close();
  }
  function restore() {
    document.documentElement.style.overflow = previousOverflow.current;
    trigger.current?.focus();
  }
  function open() {
    previousOverflow.current = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    dialog.current?.showModal();
  }
  useEffect(() => {
    const element = dialog.current;
    const wide = matchMedia("(min-width: 761px)");
    const onResize = () => {
      if (wide.matches) dialog.current?.close();
    };
    wide.addEventListener("change", onResize);
    return () => {
      wide.removeEventListener("change", onResize);
      if (element?.open)
        document.documentElement.style.overflow = previousOverflow.current;
    };
  }, []);
  return (
    <div className={styles.root}>
      <button
        ref={trigger}
        className={styles.trigger}
        onClick={open}
        aria-label="Deschide meniul"
        aria-haspopup="dialog"
      >
        <span />
        <span />
      </button>
      <dialog
        ref={dialog}
        className={styles.sheet}
        onClose={restore}
        aria-label="Navigare CHRONOS"
      >
        <header>
          <span>CHRONOS</span>
          <button onClick={close} aria-label="Închide meniul">
            ×
          </button>
        </header>
        <p>ATLASUL TĂU ÎN TIMP</p>
        <nav aria-label="Navigare mobilă">
          <a href="#colectie" onClick={close}>
            <small>01</small>Colecția <span>↗</span>
          </a>
          <a href="#descopera" onClick={close}>
            <small>02</small>Cum explorezi <span>↗</span>
          </a>
          <Link href={`/epoch/${destination}`} onClick={close}>
            <small>03</small>Începe călătoria <span>↗</span>
          </Link>
        </nav>
        <footer>Bucovina · Trei perspective asupra trecutului.</footer>
      </dialog>
    </div>
  );
}
