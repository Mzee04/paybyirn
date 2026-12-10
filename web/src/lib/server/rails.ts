import "server-only";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { DemoError } from "../errors";

const scope = "paybyirn:v1:";
type RailState = { busy: boolean; counters: Map<string, number>; day: number };
const host = globalThis as typeof globalThis & { payByIrnRails?: RailState };
const state = host.payByIrnRails ??= { busy: false, counters: new Map(), day: 0 };

async function redis<T>(command: Array<string | number>): Promise<T | undefined> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url && !token) return undefined;
  if (!url || !token) throw new DemoError("The shared demo rate limit is not configured.", 503);
  const response = await fetch(url, {
    method: "POST",
    body: JSON.stringify(command),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    cache: "no-store",
    signal: AbortSignal.timeout(4_000),
  });
  if (!response.ok) throw new DemoError("The demo rate limit is temporarily unavailable.", 503);
  const body = await response.json();
  if (body.error) throw new DemoError("The demo rate limit is temporarily unavailable.", 503);
  return body.result as T;
}

export function requireAdmin(request: Request) {
  const token = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization");
  if (!token || !supplied) throw new DemoError("Sign in with the demo administrator token.", 401);
  const a = Buffer.from("Bearer " + token);
  const b = Buffer.from(supplied);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new DemoError("The demo administrator token is invalid.", 401);
}

export async function limit(request: Request, action: "mutation" | "break" | "mock") {
  const now = Math.floor(Date.now() / 1000);
  const minute = Math.floor(now / 60);
  const day = Math.floor(now / 86_400);
  const trusted = process.env.TRUSTED_IP_HEADER;
  const ip = (trusted ? request.headers.get(trusted)?.split(",")[0]?.trim() : undefined)?.slice(0, 80) || "unknown";
  const perIp = action === "break" ? 5 : 18;
  const globalCap = action === "mock" ? 400 : 80;
  const daily = scope + (action === "mock" ? "mock:" : "write:") + day;
  const bucket = scope + action + ":" + ip + ":" + minute;
  const lua = "local a=redis.call('INCR',KEYS[1]); if a==1 then redis.call('EXPIRE',KEYS[1],120) end; " +
    "if a>tonumber(ARGV[1]) then return 0 end; " +
    "local b=redis.call('INCR',KEYS[2]); if b==1 then redis.call('EXPIRE',KEYS[2],86400) end; " +
    "return b<=tonumber(ARGV[2]) and 1 or 0";
  const allowed = await redis<number>(["EVAL", lua, 2, bucket, daily, perIp, globalCap]);
  if (allowed === 0) throw new DemoError("The shared testnet demo reached its request limit. Try again later.", 429);
  if (allowed !== undefined) return;

  if (state.day !== day) {
    state.counters.clear();
    state.day = day;
  }
  const next = (state.counters.get(bucket) ?? 0) + 1;
  const total = (state.counters.get(daily) ?? 0) + 1;
  if (next > perIp || total > globalCap) throw new DemoError("The testnet demo reached its request limit. Try again later.", 429);
  state.counters.set(bucket, next);
  state.counters.set(daily, total);
}

export async function exclusive<T>(work: () => Promise<T>) {
  if (state.busy) throw new DemoError("Another demo transaction is in progress. Try again in a moment.", 409);
  state.busy = true;
  const lock = scope + "wallet-lock";
  const owner = randomUUID();
  let acquired: "OK" | null | undefined;
  try {
    acquired = await redis<"OK" | null>(["SET", lock, owner, "NX", "EX", 180]);
    if (acquired === null) throw new DemoError("Another demo transaction is in progress. Try again in a moment.", 409);
    return await work();
  } finally {
    if (acquired === "OK") {
      const release = "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end; return 0";
      await redis(["EVAL", release, 1, lock, owner]).catch(() => {});
    }
    state.busy = false;
  }
}

export async function readJson(request: Request) {
  if (Number(request.headers.get("content-length")) > 16_384) throw new DemoError("The JSON request is too large.", 413);
  const body = await request.text();
  if (body.length > 16_384) throw new DemoError("The JSON request is too large.", 413);
  try {
    return JSON.parse(body || "{}") as unknown;
  } catch {
    throw new DemoError("Send a valid JSON request.");
  }
}
