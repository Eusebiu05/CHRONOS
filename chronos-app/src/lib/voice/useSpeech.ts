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

type UseSpeechOptions = { onTranscript?: (text: string) => void; onEnd?: () => void };

const noSubscribe = () => () => {};
let cachedSupport: { stt: boolean; tts: boolean } | null = null;
const getSupport = () =>
  (cachedSupport ??= {
    stt: Boolean(getRecognition()),
    tts: typeof window !== "undefined" && "speechSynthesis" in window,
  });
const SERVER_SUPPORT = { stt: false, tts: false };
const getServerSupport = () => SERVER_SUPPORT;

export function useSpeech({ onTranscript, onEnd }: UseSpeechOptions = {}) {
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
  const onEndRef = useRef(onEnd);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const speakSeqRef = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const levelRafRef = useRef(0);
  // Nivelul vocii, citit de masca fara re-randari React.
  const levelRef = useRef(0);
  // Cat la suta din replica s-a rostit (0..1), pentru textul care se scrie singur.
  const progressRef = useRef(0);
  const fallbackTimer = useRef(0);

  const stopAudio = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (levelRafRef.current) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = 0;
    }
    if (fallbackTimer.current) {
      window.clearInterval(fallbackTimer.current);
      fallbackTimer.current = 0;
    }
    levelRef.current = 0;
    sourceRef.current?.disconnect();
    sourceRef.current = null;
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const startLevelMeter = useCallback((audio: HTMLAudioElement) => {
    const scope = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
    if (!Ctor) return;
    const ctx = (audioCtxRef.current ??= new Ctor());
    if (ctx.state === "suspended") void ctx.resume();
    if (!analyserRef.current) {
      const node = ctx.createAnalyser();
      node.fftSize = 512;
      node.smoothingTimeConstant = 0.65;
      node.connect(ctx.destination);
      analyserRef.current = node;
    }
    const analyser = analyserRef.current;
    try {
      sourceRef.current?.disconnect();
      sourceRef.current = ctx.createMediaElementSource(audio);
      sourceRef.current.connect(analyser);
    } catch {
      return;
    }
    const data = new Uint8Array(analyser.fftSize);
    const tick = () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) {
        const value = (data[i] - 128) / 128;
        sum += value * value;
      }
      levelRef.current = Math.min(1, Math.sqrt(sum / data.length) * 9);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        progressRef.current = Math.min(1, audio.currentTime / audio.duration);
      }
      levelRafRef.current = requestAnimationFrame(tick);
    };
    tick();
  }, []);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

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
    progressRef.current = 0;
    const startedAt = Date.now();
    // fara timp real de la vocea locala: estimam dupa lungimea textului
    const estimatedMs = Math.max(1200, (text.length / 13) * 1000);
    if (fallbackTimer.current) window.clearInterval(fallbackTimer.current);
    fallbackTimer.current = window.setInterval(() => {
      progressRef.current = Math.min(1, (Date.now() - startedAt) / estimatedMs);
    }, 120);
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => {
      if (fallbackTimer.current) {
        window.clearInterval(fallbackTimer.current);
        fallbackTimer.current = 0;
      }
      progressRef.current = 1;
      setSpeaking(false);
      onEndRef.current?.();
    };
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  const speak = useCallback(
    async (text: string) => {
      const seq = ++speakSeqRef.current;
      stopAudio();
      progressRef.current = 0;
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
          onEndRef.current?.();
        };
        audio.onerror = () => {
          if (seq !== speakSeqRef.current) return;
          stopAudio();
          fallbackSpeak(text);
        };
        startLevelMeter(audio);
        await audio.play();
      } catch {
        if (seq !== speakSeqRef.current) return;
        fallbackSpeak(text);
      }
    },
    [fallbackSpeak, startLevelMeter, stopAudio],
  );

  const cancel = useCallback(() => {
    speakSeqRef.current += 1;
    stopAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window)
      window.speechSynthesis.cancel();
    setSpeaking(false);
    onEndRef.current?.();
  }, [stopAudio]);

  return {
    supported,
    listening,
    speaking,
    error,
    start,
    stop,
    speak,
    cancel,
    levelRef,
    progressRef,
  };
}
