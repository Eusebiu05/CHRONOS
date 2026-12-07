import { spawn } from "node:child_process";
import { join } from "node:path";

const MAX_TEXT = 800;
const CACHE_LIMIT = 64;
// auto = edge-tts (voce nativa romaneasca, dar serviciul cade des), apoi vocea
// masculina din Windows. Forteaza un motor cu CHRONOS_TTS_ENGINE.
const ENGINE = process.env.CHRONOS_TTS_ENGINE ?? "andrei";
const cache = new Map<string, Buffer>();

function synthesize(text: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const script = join(process.cwd(), "tools", "say.py");
    const child = spawn(
      "python",
      [
        script,
        "--text",
        text,
        "--out",
        "-",
        "--style",
        "chronos",
        "--engine",
        ENGINE,
      ],
      { windowsHide: true },
    );
    const chunks: Buffer[] = [];
    let errors = "";
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      errors += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(errors || `say.py exited ${code}`));
        return;
      }
      resolve(Buffer.concat(chunks));
    });
  });
}

function audioResponse(audio: Buffer) {
  return new Response(new Uint8Array(audio), {
    headers: {
      "content-type": "audio/mpeg",
      "content-length": String(audio.length),
      "cache-control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  let body: { text?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return Response.json({ error: "missing text" }, { status: 400 });
  if (text.length > MAX_TEXT) {
    return Response.json({ error: "text too long" }, { status: 413 });
  }

  const cached = cache.get(text);
  if (cached) return audioResponse(cached);

  try {
    const audio = await synthesize(text);
    if (audio.length === 0) {
      return Response.json({ error: "empty audio" }, { status: 502 });
    }
    if (cache.size >= CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(text, audio);
    return audioResponse(audio);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "tts failed" },
      { status: 502 },
    );
  }
}
