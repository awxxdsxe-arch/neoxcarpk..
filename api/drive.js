import { createHash, randomBytes } from "node:crypto";

export default async function handler(req, res) {
  const endpoint = "https://esrfkxrxsunkuenvznqw.supabase.co/functions/v1/drive";
  const apiKey = "sb_publishable_rTnDQ-4A7TIh0GJuw9pb6g_k8mVvzjG";
  const send = async message => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": apiKey },
      body: JSON.stringify(message)
    });
    return { status: response.status, data: await response.json().catch(() => null) };
  };

  if (req.method === "GET" && new URL(req.url, "https://local.invalid").searchParams.get("test") === "drive-check-2027") {
    const room = createHash("sha256").update("room/1/" + randomBytes(12).toString("hex")).digest("hex");
    const hostKey = randomBytes(32).toString("base64url");
    const guestKey = randomBytes(32).toString("base64url");
    const hostPass = randomBytes(32).toString("base64url");
    const create = await send({ op: "create", room, key: hostKey, seat: 0, motion: 2, host: hostPass, setup: { sector: 1, sky: 1, weather: 2, car: 1 } });
    const join = await send({ op: "join", room, key: guestKey, seat: 1, motion: 2, pin: "2468" });
    const admit = await send({ op: "admit", room, key: hostKey, seat: 0, pin: "2468" });
    const guestSync = await send({ op: "sync", room, key: guestKey, seat: 1, motion: 2, frame: "guest-frame", signal: "Z3Vlc3Q=" });
    const hostSync = await send({ op: "sync", room, key: hostKey, seat: 0, motion: 2, frame: "host-frame", signal: "aG9zdA==" });
    const guestReceive = await send({ op: "sync", room, key: guestKey, seat: 1, motion: 2 });
    const close = await send({ op: "close", room, key: hostKey, seat: 0 });
    return res.status(200).json({ create, join, admit, hostSync, guestReceive, close });
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method" });
  }
  try {
    const upstream = await send(req.body ?? {});
    return res.status(upstream.status).json(upstream.data ?? { error: "network" });
  } catch {
    return res.status(503).json({ error: "offline" });
  }
}
