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
  try {
    const game = (event.queryStringParameters && event.queryStringParameters.game) || "recorder";
    const store = getStore(STORE);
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
        updatedAt: rec.updatedAt,
      });
    }
    return json(200, { ok: true, entries });
  } catch (e) {
    return json(500, { error: e.message });
  }
};
