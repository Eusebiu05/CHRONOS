"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { answer } from "@/lib/answer";
import type { Chapter, Poi, SectionImage } from "@/lib/content";
import { findClosestSection, findMentionedPoi, sharedKeywords } from "@/lib/map";
import { splitInTwo } from "@/lib/text";
import { cn } from "@/lib/cn";

type Scene = SectionImage & { an?: number };

// textul se arata pana la cuvantul rostit acum; cand lectura se opreste, apare intreg
const storyText = (story: { text: string; reveal?: number }) => {
  const ratio = story.reveal ?? 1;
  if (ratio >= 1) return story.text;
  const cut = Math.floor(story.text.length * Math.max(0, ratio));
  const visible = story.text.slice(0, cut);
  const lastSpace = visible.lastIndexOf(" ");
  return lastSpace > 0 ? visible.slice(0, lastSpace) : visible;
};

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
  announcement?: { text: string; seq: number } | null;
  className?: string;
  /** Locurile din baza de date; locul amintit ajunge in scena din stanga. */
  pois?: Poi[];
  onScene?: (scene: Scene | null) => void;
  /** Butonul de deasupra casetei de scris. */
  onSurprise?: () => void;
  /** Fragmentele rostite pana acum, in ordinea povestii. */
  stories?: { titlu: string; text: string }[];
  /** Cat din ultimul fragment s-a rostit (0..1). */
  reveal?: number;
  /** Fragmentul care se rosteste acum; doar el se scrie progresiv. */
  revealFor?: string;
  /** Intrebari sugerate, afisate dupa ce povestea s-a terminat. */
  suggestions?: string[];
  /** Se apeleaza dupa ce o sugestie a fost aleasa, ca sa dispara butoanele. */
  onSuggestUsed?: () => void;
};

export function ChatPanel({
  chapter,
  onSpeak,
  stt,
  transcript,
  onAnswer,
  announcement,
  className,
  pois = [],
  onScene,
  onSurprise,
  stories = [],
  reveal = 1,
  revealFor,
  suggestions = [],
  onSuggestUsed,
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
      setInput("");
      setMessages((prev) => [...prev, { role: "user", text }]);
      const reply = await answer(text, chapter);
      if (!mounted.current) return;
      busy.current = false;
      setPending(false);
      setMessages((prev) => [...prev, { role: "bot", text: reply }]);
      onAnswer?.(text);
      onSpeak(reply);
      // imaginea din stanga urmeaza subiectul: locul numit, altfel fragmentul cel mai apropiat
      const poi = findMentionedPoi(`${text} ${reply}`, pois);
      if (poi) {
        onScene?.({ src: poi.imagine, titlu: poi.titlu, an: poi.an });
      } else {
        const section = findClosestSection(`${text} ${reply}`, chapter.sectiuni);
        if (section?.imagini?.length) {
          const images = section.imagini;
          // la doua imagini, o alege pe cea a carei jumatati de text se potriveste
          let index = 0;
          if (images.length > 1) {
            const [firstHalf, secondHalf] = splitInTwo(section.text);
            index =
              sharedKeywords(reply, secondHalf) > sharedKeywords(reply, firstHalf)
                ? 1
                : 0;
          }
          const image = images[index] ?? images[0];
          onScene?.({ ...image, an: section.imagineAn });
        } else {
          onScene?.(null);
        }
      }
    },
    [chapter, onSpeak, onAnswer, onScene, pois],
  );

  useEffect(() => {
    if (!transcript || transcript.seq === sentSeq.current) return;
    sentSeq.current = transcript.seq;
    void send(transcript.text);
  }, [transcript, send]);

  const announcedSeq = useRef(0);
  const [notices, setNotices] = useState<Message[]>([]);

  useEffect(() => {
    if (!announcement || announcement.seq === announcedSeq.current) return;
    announcedSeq.current = announcement.seq;
    // anunturile nu se salveaza in istoric: apar doar in sesiunea curenta
    setNotices((prev) => [...prev, { role: "bot", text: announcement.text }]);
  }, [announcement]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages));
    } catch {
      // storage can be full or blocked; the conversation still works in memory
    }
  }, [messages, storageKey]);

  const stickToBottom = useRef(true);

  useEffect(() => {
    const list = listRef.current;
    // nu smulge cititorul daca a derulat in sus
    if (list && stickToBottom.current) list.scrollTop = list.scrollHeight;
  }, [messages, stories.length, reveal]);

  return (
    <section
      className={cn("flex min-h-0 flex-col", className)}
      aria-label="Conversație"
    >
      <div
        ref={listRef}
        onScroll={() => {
          const list = listRef.current;
          if (!list) return;
          stickToBottom.current =
            list.scrollHeight - list.scrollTop - list.clientHeight < 40;
        }}
        className="thin-scroll min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4"
      >
        {stories.map((item) => (
          <div
            key={`story-${item.titlu}`}
            className="border-l-2 border-ochre py-1 pl-3 text-[0.95rem] leading-relaxed text-plaster/85"
          >
            <span className="mb-1 block text-xs uppercase tracking-[0.12em] text-plaster/35">
              Povestea · {item.titlu}
            </span>
            {item.titlu === revealFor
              ? storyText({ text: item.text, reveal })
              : item.text}
          </div>
        ))}
        {notices.map((notice, index) => (
          <div
            key={`notice-${index}`}
            className="max-w-[92%] border-l-2 border-ochre py-1 pl-3 text-[0.95rem] leading-relaxed text-plaster/85"
          >
            <span className="mb-1 block text-xs text-plaster/45">
              {chapter.personaj.nume}
            </span>
            {notice.text}
          </div>
        ))}
        {messages.map((message, index) => (
          <div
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
          </div>
        ))}
        {pending && (
          <p role="status" className="px-3 text-xs text-ochre">
            Caut în povestea acestui capitol…
          </p>
        )}
      </div>

      {stt.error ? (
        <p
          role="alert"
          className="border-t border-oxblood/40 px-4 py-2 text-sm text-oxblood"
        >
          {stt.error}
        </p>
      ) : null}

      {suggestions.length > 0 ? (
        <div className="border-t border-plaster/10 px-4 py-2.5">
          <p className="mb-2 text-[10px] uppercase tracking-[0.12em] text-plaster/35">
            Întrebări sugerate
          </p>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((question) => (
              <button
                key={question}
                type="button"
                disabled={pending}
                onClick={() => {
                  onSuggestUsed?.();
                  void send(question);
                }}
                className="min-h-8 rounded-full border border-plaster/15 px-3 text-[11px] text-plaster/65 transition-colors hover:border-ochre/60 hover:text-plaster disabled:opacity-40"
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {onSurprise ? (
        <div className="flex justify-end border-t border-plaster/10 px-4 py-2">
          <button
            type="button"
            onClick={onSurprise}
            className="rounded-full border border-plaster/25 px-3 py-1.5 text-[10px] tracking-[0.08em] text-plaster/70 transition-colors hover:border-ochre hover:text-plaster"
          >
            ↝ Surprinde-mă
          </button>
        </div>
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
          rows={1}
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
              "grid min-h-11 min-w-11 place-items-center rounded-sm border transition-colors",
              stt.listening
                ? "border-ochre bg-ochre/20 text-plaster"
                : "border-ochre/30 text-plaster/70 hover:border-ochre hover:text-plaster",
            )}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
            </svg>
          </button>
        ) : null}
        <button
          type="submit"
          disabled={pending || !input.trim()}
          aria-label="Trimite"
          className="grid min-h-11 min-w-11 place-items-center rounded-sm bg-ochre text-ink transition-colors hover:bg-ochre/85 disabled:opacity-40"
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 12h15M13 6l6 6-6 6" />
          </svg>
        </button>
      </form>
    </section>
  );
}
