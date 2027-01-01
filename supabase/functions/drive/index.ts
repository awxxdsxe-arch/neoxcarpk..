const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" }
});
const validHash = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const validToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{43}$/.test(v);
const validSetup = (v: any) => !!v &&
  Number.isInteger(v.sector) && v.sector >= 0 && v.sector < 6 &&
  Number.isInteger(v.sky) && v.sky >= 0 && v.sky < 3 &&
  Number.isInteger(v.weather) && v.weather >= 0 && v.weather < 4 &&
  Number.isInteger(v.car) && v.car >= 0 && v.car < 3;
const toHex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), v => v.toString(16).padStart(2, "0")).join("");

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ error: "method" }, 405);
  const origin = request.headers.get("Origin");
  if (origin && !/^https:\/\/(?:[a-z0-9-]+\.)*vercel\.app$/i.test(origin) &&
      origin !== "https://mycr-navy.vercel.app") return json({ error: "closed" }, 403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) {
    return json({ error: "request" }, 400);
  }
  let message: any;
  try {
    const raw = await request.text();
    if (raw.length > 12288) return json({ error: "request" }, 400);
    message = JSON.parse(raw);
  } catch {
    return json({ error: "request" }, 400);
  }
  if (!message || !validHash(message.room) || !validToken(message.key) || ![0, 1].includes(message.seat)) {
    return json({ error: "request" }, 400);
  }
  if (message.op === "create" && (message.seat !== 0 || !validToken(message.host) || !validSetup(message.setup))) {
    return json({ error: "closed" }, 403);
  }
  if (message.op === "join" && (message.seat !== 1 || !/^\d{4}$/.test(message.pin || ""))) {
    return json({ error: "request" }, 400);
  }
  if (message.op === "admit" && (message.seat !== 0 || !/^\d{4}$/.test(message.pin || ""))) {
    return json({ error: "request" }, 400);
  }
  if (message.frame != null && (typeof message.frame !== "string" || message.frame.length > 1800 || !/^[\x20-\x7e]+$/.test(message.frame))) {
    return json({ error: "request" }, 400);
  }
  if (message.signal !== undefined && message.signal !== null &&
      (typeof message.signal !== "string" || message.signal.length > 9728 || !/^[A-Za-z0-9+/=]+$/.test(message.signal))) {
    return json({ error: "request" }, 400);
  }
  if (!["create", "join", "admit", "sync", "resume", "close"].includes(message.op)) {
    return json({ error: "request" }, 400);
  }
  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
      JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    if (!serviceKey || !supabaseUrl) return json({ error: "offline" }, 503);
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("seat/" + message.key));
    const response = await fetch(supabaseUrl.replace(/\/$/, "") + "/rest/v1/rpc/drive_exchange", {
      method: "POST",
      headers: { "apikey": serviceKey, "Authorization": "Bearer " + serviceKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        p_op: message.op, p_room: message.room, p_key: toHex(digest),
        p_seat: message.seat, p_payload: message, p_now: Date.now()
      })
    });
    const result: any = await response.json().catch(() => null);
    if (!response.ok || !result || typeof result !== "object") return json({ error: "unavailable" }, 503);
    const status = Number(result._status) || 200;
    delete result._status;
    return json(result, status);
  } catch {
    return json({ error: "unavailable" }, 503);
  }
});
