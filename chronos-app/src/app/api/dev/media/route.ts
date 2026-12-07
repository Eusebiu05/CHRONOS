import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Utilitar local: salveaza in public/media/flow pozele generate in browser (Flow),
// care nu pot fi descarcate prin Chrome automat. Doar in dezvoltare.
const DIR = join(process.cwd(), "public", "media", "flow");
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};

export async function GET(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return new Response("not available", { status: 404, headers: CORS });
  }
  const name = new URL(request.url).searchParams.get("name") ?? "";
  if (!/^[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(name)) {
    return new Response("bad name", { status: 400, headers: CORS });
  }
  try {
    const file = await readFile(join(DIR, name));
    return new Response(new Uint8Array(file), {
      headers: { ...CORS, "content-type": name.endsWith(".png") ? "image/png" : "image/jpeg" },
    });
  } catch {
    return new Response("not found", { status: 404, headers: CORS });
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production") {
    return Response.json({ error: "not available" }, { status: 404 });
  }
  let body: { name?: unknown; data?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400, headers: CORS });
  }
  const name = typeof body.name === "string" ? body.name : "";
  const data = typeof body.data === "string" ? body.data : "";
  if (!/^[a-z0-9-]+\.(jpg|jpeg|png|webp)$/.test(name) || !data) {
    return Response.json({ error: "bad payload" }, { status: 400, headers: CORS });
  }
  const buffer = Buffer.from(data, "base64");
  if (buffer.length < 1024) {
    return Response.json({ error: "too small" }, { status: 400, headers: CORS });
  }
  await mkdir(DIR, { recursive: true });
  await writeFile(join(DIR, name), buffer);
  return Response.json({ saved: name, bytes: buffer.length }, { headers: CORS });
}
