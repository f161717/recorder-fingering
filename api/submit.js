const { getRedis } = require("../lib/redis");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method Not Allowed" });
    return;
  }
  try {
    let b = req.body;
    if (typeof b === "string") {
      try { b = JSON.parse(b || "{}"); } catch (e) { b = {}; }
    }
    b = b || {};

    const game = String(b.game || "recorder").slice(0, 40);
    const id = String(b.id || "").trim();
    const version = b.version === "simple" ? "simple" : "normal";
    const time = Number(b.time);
    const score = Number(b.score) || 0;

    if (!/^\d{5}$/.test(id)) { res.status(400).json({ error: "invalid id" }); return; }
    if (!isFinite(time) || time < 0) { res.status(400).json({ error: "invalid time" }); return; }

    const redis = getRedis();
    const key = `${game}:${version}:${id}`;
    let prev = null;
    try { prev = await redis.get(key); } catch (e) { prev = null; }

    const rec = {
      id,
      version,
      tries: (prev && Number(prev.tries)) ? Number(prev.tries) + 1 : 1,
      updatedAt: new Date().toISOString(),
    };

    if (prev && typeof prev.bestTime === "number" && prev.bestTime <= time) {
      rec.bestTime = prev.bestTime;
      rec.bestScore = Number(prev.bestScore) || 0;
    } else {
      rec.bestTime = time;
      rec.bestScore = score;
    }

    await redis.set(key, rec);
    res.status(200).json({ ok: true, key });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
