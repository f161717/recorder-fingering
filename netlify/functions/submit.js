const { getStore } = require("@netlify/blobs");

const STORE = "recorder-records";

function json(code, obj) {
  return {
    statusCode: code,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(obj),
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method Not Allowed" });
  try {
    const b = JSON.parse(event.body || "{}");
    const game = String(b.game || "recorder").slice(0, 40);
    const id = String(b.id || "").trim();
    const version = b.version === "simple" ? "simple" : "normal";
    const time = Number(b.time);
    const score = Number(b.score) || 0;

    if (!/^\d{5}$/.test(id)) return json(400, { error: "invalid id" });
    if (!isFinite(time) || time < 0) return json(400, { error: "invalid time" });

    const store = getStore(STORE);
    const key = `${game}:${version}:${id}`;
    let prev = null;
    try { prev = await store.get(key, { type: "json" }); } catch (e) { prev = null; }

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

    await store.setJSON(key, rec);
    return json(200, { ok: true, key });
  } catch (e) {
    return json(500, { error: e.message });
  }
};
