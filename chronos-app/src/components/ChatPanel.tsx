"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { answer } from "@/lib/answer";
import type { Chapter } from "@/lib/content";
import { cn } from "@/lib/cn";

type Message = { role: "user" | "bot"; text: string };

type SpeechControls = {
  supported: boolean;
  listening: boolean;
  error: string | null;
  start(): void;
  stop(): void;
};

type ChatPanelProps = {
  chapter: Chapter;
  onSpeak(text: string): void;
  stt: SpeechControls;
  transcript: { text: string; seq: number } | null;
  voiceOn?: boolean;
  onToggleVoice?: () => void;
  onAnswer?: (text: string) => void;
  onBusyChange?: (busy: boolean) => void;
  announcement?: { text: string; seq: number } | null;
  className?: string;
};

export function ChatPanel({
  chapter,
  onSpeak,
  stt,
  transcript,
  voiceOn = true,
  onToggleVoice,
  onAnswer,
  onBusyChange,
  announcement,
  className,
}: ChatPanelProps) {
  const storageKey = `chronos:chat:${chapter.id}`;
  const [messages, setMessages] = useState<Message[]>(() =>
    chapter.replici[0] ? [{ role: "bot", text: chapter.replici[0] }] : [],
  );
  const hydrated = useRef(false);

  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? (JSON.parse(raw) as unknown) : null;
      if (Array.isArray(parsed) && parsed.length > 0) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring a saved conversation after hydration
        setMessages(
          parsed.filter(
            (m): m is Message =>
              typeof m === "object" &&
              m !== null &&
              (m.role === "user" || m.role === "bot") &&
              typeof m.text === "string",
          ),
        );
      }
    } catch {
      // ignore a broken stored conversation
    }
  }, [storageKey]);
  const [input, setInput] = useState("");
  const sentSeq = useRef(0);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const listRef = useRef<HTMLDivElement>(null);

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busy.current) return;
      busy.current = true;
      setPending(true);
      onBusyChange?.(true);
      setInput("");
      setMessages((prev) => [...prev, { role: "user", text }]);
      try {
        const reply = await answer(text, chapter);
        if (!mounted.current) return;
        setMessages((prev) => [...prev, { role: "bot", text: reply }]);
        onAnswer?.(text);
        onSpeak(reply);
      } finally {
        busy.current = false;
        if (mounted.current) {
          setPending(false);
          onBusyChange?.(false);
        }
      }
    },
    [chapter, onSpeak, onAnswer, onBusyChange],
  );

  useEffect(() => {
    if (!transcript || transcript.seq === sentSeq.current) return;
    sentSeq.current = transcript.seq;
    void send(transcript.text);
  }, [transcript, send]);

  const announcedSeq = useRef(0);

  useEffect(() => {
    if (!announcement || announcement.seq === announcedSeq.current) return;
    announcedSeq.current = announcement.seq;
    setMessages((prev) => [...prev, { role: "bot", text: announcement.text }]);
  }, [announcement]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages));
    } catch {
      // storage can be full or blocked; the conversation still works in memory
    }
  }, [messages, storageKey]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  return (
    <section
      className={cn("flex min-h-0 flex-col", className)}
      aria-label="Conversație"
    >
      <div
        ref={listRef}
        className="thin-scroll min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4"
      >
        {messages.map((message, index) => (
          <p
            key={`${message.role}-${index}`}
            className={cn(
              "max-w-[92%] border-l-2 py-1 pl-3 text-[0.95rem] leading-relaxed",
              message.role === "user"
                ? "ml-auto border-oxblood text-plaster"
                : "border-ochre text-plaster/85",
            )}
          >
            <span className="mb-1 block text-xs text-plaster/45">
              {message.role === "user" ? "Tu" : chapter.personaj.nume}
            </span>
            {message.text}
          </p>
        ))}
        {pending && (
          <p role="status" className="px-3 text-xs text-ochre">
            Caut în povestea acestui capitol…
          </p>
        )}
      </div>

      <div className="thin-scroll flex flex-wrap gap-1.5 border-t border-plaster/10 px-4 py-2.5">
        {chapter.sectiuni.map((section) => (
          <button
            key={section.titlu}
            type="button"
            disabled={pending}
            onClick={() => void send(`Spune-mi despre ${section.titlu}.`)}
            className="min-h-8 rounded-full border border-plaster/12 px-3 text-[11px] text-plaster/55 transition-colors hover:border-ochre/60 hover:text-plaster"
          >
            {section.titlu}
          </button>
        ))}
      </div>

      {stt.error ? (
        <p
          role="alert"
          className="border-t border-oxblood/40 px-4 py-2 text-sm text-oxblood"
        >
          {stt.error}
        </p>
      ) : null}

      <form
        className="flex items-end gap-2 border-t border-ochre/20 px-3 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send(input);
        }}
      >
        <textarea
          aria-label="Întrebarea ta pentru ghid"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          placeholder={`Întreabă despre ${chapter.titlu.toLowerCase()}…`}
          className="thin-scroll max-h-28 min-h-11 flex-1 resize-none rounded-sm border border-ochre/25 bg-plaster/5 px-3 py-2 text-sm text-plaster placeholder:text-plaster/35 focus:border-ochre focus:outline-none"
        />
        {stt.supported ? (
          <button
            type="button"
            onClick={stt.listening ? stt.stop : stt.start}
            aria-pressed={stt.listening}
            aria-label={
              stt.listening ? "Oprește microfonul" : "Pornește microfonul"
            }
            className={cn(
              "min-h-11 min-w-11 rounded-sm border px-3 text-sm transition-colors",
              stt.listening
                ? "border-ochre bg-ochre/20 text-plaster"
                : "border-ochre/30 text-plaster/70 hover:border-ochre hover:text-plaster",
            )}
          >
            {stt.listening ? "ascult…" : "vorbește"}
          </button>
        ) : null}
        {onToggleVoice ? (
          <button
            type="button"
            onClick={onToggleVoice}
            aria-label={voiceOn ? "Oprește vocea" : "Pornește vocea"}
            className={cn(
              "min-h-11 rounded-sm border px-3 text-sm transition-colors",
              voiceOn
                ? "border-ochre/40 text-plaster/80"
                : "border-oxblood/50 text-plaster/45",
            )}
          >
            {voiceOn ? "voce" : "mut"}
          </button>
        ) : null}
        <button
          type="submit"
          disabled={pending || !input.trim()}
          className="min-h-11 rounded-sm bg-ochre px-4 text-sm font-medium text-ink transition-colors hover:bg-ochre/85"
        >
          Trimite
        </button>
      </form>
    </section>
  );
}
