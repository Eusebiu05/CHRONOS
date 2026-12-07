"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

type RecognitionResult = { transcript: string };

type RecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((event: { results: ArrayLike<ArrayLike<RecognitionResult>> }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

type RecognitionCtor = new () => RecognitionLike;

const getRecognition = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
};

type UseSpeechOptions = { onTranscript?: (text: string) => void };

const noSubscribe = () => () => {};
let cachedSupport: { stt: boolean; tts: boolean } | null = null;
const getSupport = () =>
  (cachedSupport ??= {
    stt: Boolean(getRecognition()),
    tts: typeof window !== "undefined" && "speechSynthesis" in window,
  });
const SERVER_SUPPORT = { stt: false, tts: false };
const getServerSupport = () => SERVER_SUPPORT;

export function useSpeech({ onTranscript }: UseSpeechOptions = {}) {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supported = useSyncExternalStore(
    noSubscribe,
    getSupport,
    getServerSupport,
  );
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const speakSeqRef = useRef(0);

  const stopAudio = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      stopAudio();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [stopAudio]);

  const start = useCallback(() => {
    const Ctor = getRecognition();
    if (!Ctor) return;
    setError(null);
    const recognition = new Ctor();
    recognition.lang = "ro-RO";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? "";
      if (text) onTranscriptRef.current?.(text);
    };
    recognition.onerror = (event) => {
      setError(
        event.error === "not-allowed"
          ? "Microfonul nu este permis. Verifică permisiunile browserului."
          : `Eroare microfon: ${event.error}`,
      );
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError("Microfonul nu a putut porni. Încearcă din nou.");
      setListening(false);
    }
  }, []);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    setListening(false);
  }, []);

  // Voce de zeu: TTS-ul serverului, coborat in tonalitate, cu ecou. Fallback pe vocea locala.
  const fallbackSpeak = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ro-RO";
    utterance.pitch = 0.5;
    utterance.rate = 0.88;
    const voice = window.speechSynthesis
      .getVoices()
      .find((item) => item.lang.toLowerCase().startsWith("ro"));
    if (voice) utterance.voice = voice;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  const speak = useCallback(
    async (text: string) => {
      const seq = ++speakSeqRef.current;
      stopAudio();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setSpeaking(true);
      try {
        const response = await fetch("/api/voice", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (!response.ok) throw new Error(`voice ${response.status}`);
        const blob = await response.blob();
        if (seq !== speakSeqRef.current) return;
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audioUrlRef.current = url;
        audio.onended = () => {
          if (seq !== speakSeqRef.current) return;
          setSpeaking(false);
          stopAudio();
        };
        audio.onerror = () => {
          if (seq !== speakSeqRef.current) return;
          stopAudio();
          fallbackSpeak(text);
        };
        await audio.play();
      } catch {
        if (seq !== speakSeqRef.current) return;
        fallbackSpeak(text);
      }
    },
    [fallbackSpeak, stopAudio],
  );

  const cancel = useCallback(() => {
    speakSeqRef.current += 1;
    stopAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window)
      window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [stopAudio]);

  return { supported, listening, speaking, error, start, stop, speak, cancel };
}
