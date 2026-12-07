import { spawn } from "node:child_process";
import { connect } from "node:net";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const MAX_TEXT = 400;
const AUDIO_DIR = join(process.cwd(), "public", "robot-audio");

function synthesize(text: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const script = join(process.cwd(), "tools", "say.py");
    const child = spawn("python", [script, "--text", text, "--out", "-"], {
      windowsHide: true,
    });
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

function pushToRobot(audio: Buffer): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect(8788, "127.0.0.1");
    let response = "";
    socket.on("connect", () => {
      const header = Buffer.alloc(5);
      header.write("A", 0);
      header.writeUInt32BE(audio.length, 1);
      socket.write(header);
      socket.write(audio);
    });
    socket.on("data", (chunk) => {
      response += chunk.toString();
      if (response.includes("ok")) {
        socket.end();
        resolve();
      } else if (response.includes("error") || response.includes("short")) {
        socket.end();
        reject(new Error(`bridge: ${response}`));
      }
    });
    socket.on("error", reject);
    socket.setTimeout(20000, () => {
      socket.destroy();
      reject(new Error("bridge timeout"));
    });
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

  let audio: Buffer;
  try {
    audio = await synthesize(text);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "tts failed" },
      { status: 502 },
    );
  }
  if (audio.length === 0) {
    return Response.json({ error: "empty audio" }, { status: 502 });
  }

  const id = randomUUID();
  await mkdir(AUDIO_DIR, { recursive: true });
  await writeFile(join(AUDIO_DIR, `${id}.adpcm`), audio);

  try {
    await pushToRobot(audio);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "serial push failed" },
      { status: 502 },
    );
  }

  return Response.json({ id, bytes: audio.length, sent: true });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("bad id", { status: 400 });
  try {
    const audio = await readFile(join(AUDIO_DIR, `${id}.adpcm`));
    return new Response(new Uint8Array(audio), {
      headers: {
        "content-type": "application/octet-stream",
        "content-length": String(audio.length),
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return new Response(
      `not found ${join(AUDIO_DIR, `${id}.adpcm`)} :: ${error instanceof Error ? error.message : ""}`,
      { status: 404 },
    );
  }
}
