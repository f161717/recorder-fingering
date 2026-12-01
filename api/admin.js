const { getRedis, scanKeys } = require("../lib/redis");

const PASSWORD = process.env.ADMIN_PASSWORD || "2468";

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Method Not Allowed" });
    return;
  }

  let b = req.body;
  if (typeof b === "string") {
    try { b = JSON.parse(b || "{}"); } catch (e) { b = {}; }
  }
  b = b || {};

  const action = String(b.action || "");
  const game = String(b.game || "recorder");

  if (String(b.password || "") !== PASSWORD) {
    res.status(401).json({ ok: false, error: "密碼錯誤" });
    return;
  }

  try {
    const redis = getRedis();

    if (action === "check") {
      res.status(200).json({ ok: true });
      return;
    }

    if (action === "list") {
      const keys = await scanKeys(redis, `${game}:*`);
      const entries = [];
      if (keys.length) {
        const vals = await redis.mget(...keys);
        for (let i = 0; i < keys.length; i++) {
          const rec = vals[i];
          if (!rec) continue;
          entries.push({
            key: keys[i],
            id: rec.id,
            version: rec.version,
            time: rec.bestTime,
            score: rec.bestScore,
            tries: rec.tries,
          });
        }
      }
      res.status(200).json({ ok: true, entries });
      return;
    }

    if (action === "delete") {
      const key = String(b.key || "");
      if (!key.startsWith(`${game}:`)) { res.status(400).json({ ok: false, error: "invalid key" }); return; }
      await redis.del(key);
      res.status(200).json({ ok: true });
      return;
    }

    if (action === "import") {
      const raw = b.records || {};
      const mode = b.mode === "replace" ? "replace" : "merge";
      let count = 0;
      for (const id of Object.keys(raw)) {
        if (!/^\d{5}$/.test(id)) continue;
        const rec = raw[id] || {};
        const versions = {};
        if (rec.s || rec.n) { versions.s = rec.s; versions.n = rec.n; }
        else if (typeof rec.best === "number") { versions.n = rec; }

        for (const v of Object.keys(versions)) {
          const r = versions[v];
          if (!r || typeof r.best !== "number") continue;
          const version = v === "s" ? "simple" : "normal";
          const key = `${game}:${version}:${id}`;
          let prev = null;
          if (mode === "merge") {
            try { prev = await redis.get(key); } catch (e) { prev = null; }
          }
          const base = {
            id,
            version,
            tries: Math.max(Number(r.tries) || 1, (prev && Number(prev.tries)) || 0),
            bestTime: r.best,
            bestScore: Number(r.fails) || 0,
            updatedAt: new Date().toISOString(),
          };
          if (prev && typeof prev.bestTime === "number" && prev.bestTime <= r.best) {
            base.bestTime = prev.bestTime;
            base.bestScore = Number(prev.bestScore) || 0;
          }
          await redis.set(key, base);
          count++;
        }
      }
      res.status(200).json({ ok: true, imported: count });
      return;
    }

    res.status(400).json({ ok: false, error: "unknown action" });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
};
