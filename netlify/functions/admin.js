const { getStore } = require("@netlify/blobs");

const STORE = "recorder-records";
const PASSWORD = process.env.ADMIN_PASSWORD || "2468";

function json(code, obj) {
  return {
    statusCode: code,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(obj),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "Method Not Allowed" });

  let b = {};
  try { b = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { ok: false, error: "bad body" }); }

  const action = String(b.action || "");
  const game = String(b.game || "recorder");
  const store = getStore(STORE);

  if (String(b.password || "") !== PASSWORD) {
    return json(401, { ok: false, error: "密碼錯誤" });
  }

  try {
    if (action === "check") {
      return json(200, { ok: true });
    }

    if (action === "list") {
      const { blobs } = await store.list({ prefix: `${game}:` });
      const entries = [];
      for (const bl of blobs) {
        let rec = null;
        try { rec = await store.get(bl.key, { type: "json" }); } catch (e) { rec = null; }
        if (!rec) continue;
        entries.push({
          key: bl.key,
          id: rec.id,
          version: rec.version,
          time: rec.bestTime,
          score: rec.bestScore,
          tries: rec.tries,
        });
      }
      return json(200, { ok: true, entries });
    }

    if (action === "delete") {
      const key = String(b.key || "");
      if (!key.startsWith(`${game}:`)) return json(400, { ok: false, error: "invalid key" });
      await store.delete(key);
      return json(200, { ok: true });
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
            try { prev = await store.get(key, { type: "json" }); } catch (e) { prev = null; }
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
          await store.setJSON(key, base);
          count++;
        }
      }
      return json(200, { ok: true, imported: count });
    }

    return json(400, { ok: false, error: "unknown action" });
  } catch (e) {
    return json(500, { ok: false, error: e.message });
  }
};
