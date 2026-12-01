const { Redis } = require("@upstash/redis");

function getRedis() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    throw new Error("Redis 環境變數未設定：請設定 KV_REST_API_URL/TOKEN 或 UPSTASH_REDIS_REST_URL/TOKEN");
  }
  return new Redis({ url, token });
}

async function scanKeys(redis, match) {
  let cursor = "0";
  const keys = [];
  do {
    const res = await redis.scan(cursor, { match, count: 200 });
    cursor = res[0];
    const batch = res[1] || [];
    for (const k of batch) keys.push(k);
  } while (cursor !== "0");
  return keys;
}

module.exports = { getRedis, scanKeys };
