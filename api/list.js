const { getRedis, scanKeys } = require("../lib/redis");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "Method Not Allowed" });
    return;
  }
  try {
    const game = String((req.query && req.query.game) || "recorder");
    const redis = getRedis();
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
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
};
