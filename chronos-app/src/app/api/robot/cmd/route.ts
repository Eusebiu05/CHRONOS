import { connect } from "node:net";

export function sendCommand(line: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = connect(8788, "127.0.0.1");
    let response = "";
    socket.on("connect", () => {
      socket.write(`C${line}\n`);
    });
    socket.on("data", (chunk) => {
      response += chunk.toString();
      if (response.includes("ok")) {
        socket.end();
        resolve();
      }
    });
    socket.on("error", reject);
    socket.setTimeout(5000, () => {
      socket.destroy();
      reject(new Error("bridge timeout"));
    });
  });
}

function commandLine(name: string, args: Record<string, unknown>): string {
  if (name === "move") {
    const dir = typeof args.dir === "string" ? args.dir : "fwd";
    const ms = typeof args.ms === "number" ? args.ms : 400;
    return `move ${dir} ${ms}`;
  }
  if (name === "spin") {
    const deg = typeof args.deg === "number" ? args.deg : 0;
    return `spin ${deg}`;
  }
  if (name === "beat") {
    const index = typeof args.index === "number" ? args.index : 255;
    return `beat ${index}`;
  }
  if (name === "stop") return "stop";
  return "";
}

export async function POST(request: Request) {
  let body: { name?: unknown; args?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name : "";
  const args =
    body.args && typeof body.args === "object"
      ? (body.args as Record<string, unknown>)
      : {};
  const line = commandLine(name, args);
  if (!line) return Response.json({ error: "unknown command" }, { status: 400 });

  try {
    await sendCommand(line);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "bridge failed" },
      { status: 502 },
    );
  }
  return Response.json({ sent: line });
}
