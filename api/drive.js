export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "method" });
  }
  try {
    const upstream = await fetch("https://esrfkxrxsunkuenvznqw.supabase.co/functions/v1/drive", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": "sb_publishable_rTnDQ-4A7TIh0GJuw9pb6g_k8mVvzjG"
      },
      body: JSON.stringify(req.body ?? {})
    });
    const data = await upstream.json().catch(() => ({ error: "network" }));
    return res.status(upstream.status).json(data);
  } catch {
    return res.status(503).json({ error: "offline" });
  }
}
