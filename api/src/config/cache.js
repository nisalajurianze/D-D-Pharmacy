import net from "node:net";
import tls from "node:tls";
import { env } from "./env.js";

const CACHE_PREFIX = "pharmacy-cache:";
const REDIS_COMMAND_TIMEOUT_MS = 5_000;

export function createMemoryStore() {
  const store = new Map();
  const ttlMap = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, expiry] of ttlMap) {
      if (now > expiry) {
        store.delete(key);
        ttlMap.delete(key);
      }
    }
  }, 60_000);
  cleanup.unref?.();

  return {
    async get(key) {
      const expiry = ttlMap.get(key);
      if (expiry && Date.now() > expiry) {
        store.delete(key);
        ttlMap.delete(key);
        return null;
      }
      return store.get(key) || null;
    },

    set(key, value, ttlMs = 60_000) {
      store.set(key, value);
      ttlMap.set(key, Date.now() + ttlMs);
    },

    del(key) {
      store.delete(key);
      ttlMap.delete(key);
    },

    invalidatePattern(pattern) {
      for (const key of store.keys()) {
        if (key.includes(pattern)) {
          store.delete(key);
          ttlMap.delete(key);
        }
      }
    },

    clear() {
      store.clear();
      ttlMap.clear();
    }
  };
}

export function createRedisStore(redisUrl, fallback = createMemoryStore()) {
  return new RedisBackedStore(redisUrl, fallback);
}

class RedisBackedStore {
  constructor(redisUrl, fallback) {
    this.fallback = fallback;
    this.client = new RedisClient(redisUrl);
    this.warned = false;
  }

  async get(key) {
    const fallbackValue = await this.fallback.get(key);
    try {
      const raw = await this.client.command(["GET", this.cacheKey(key)]);
      if (!raw) return fallbackValue;
      return JSON.parse(raw);
    } catch (error) {
      this.handleRedisError(error);
      return fallbackValue;
    }
  }

  set(key, value, ttlMs = 60_000) {
    this.fallback.set(key, value, ttlMs);
    this.runRedis(["SET", this.cacheKey(key), JSON.stringify(value), "PX", String(ttlMs)]);
  }

  del(key) {
    this.fallback.del(key);
    this.runRedis(["DEL", this.cacheKey(key)]);
  }

  async invalidatePattern(pattern) {
    this.fallback.invalidatePattern(pattern);
    try {
      await this.deleteRedisPattern(`*${pattern}*`);
    } catch (error) {
      this.handleRedisError(error);
    }
  }

  async clear() {
    this.fallback.clear();
    try {
      await this.deleteRedisPattern("*");
    } catch (error) {
      this.handleRedisError(error);
    }
  }

  cacheKey(key) {
    return `${CACHE_PREFIX}${key}`;
  }

  async deleteRedisPattern(pattern) {
    let cursor = "0";
    do {
      const result = await this.client.command(["SCAN", cursor, "MATCH", `${CACHE_PREFIX}${pattern}`, "COUNT", "100"]);
      cursor = String(result?.[0] || "0");
      const keys = Array.isArray(result?.[1]) ? result[1] : [];
      if (keys.length) await this.client.command(["DEL", ...keys]);
    } while (cursor !== "0");
  }

  runRedis(command) {
    this.client.command(command).catch((error) => this.handleRedisError(error));
  }

  handleRedisError(error) {
    this.client.disconnect();
    if (!this.warned) {
      console.warn("Redis cache unavailable; using in-memory cache:", error.message);
      this.warned = true;
    }
  }
}

class RedisClient {
  constructor(redisUrl) {
    this.url = new URL(redisUrl);
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.queue = [];
    this.connecting = null;
  }

  async command(args) {
    await this.connect();
    return this.rawCommand(args);
  }

  async connect() {
    if (this.socket && !this.socket.destroyed) return;
    if (this.connecting) return this.connecting;

    this.connecting = new Promise((resolve, reject) => {
      const isTls = this.url.protocol === "rediss:";
      const port = Number(this.url.port || (isTls ? 6380 : 6379));
      const options = { host: this.url.hostname, port };
      if (isTls) options.servername = this.url.hostname;
      const socket = isTls ? tls.connect(options) : net.connect(options);
      const connectTimer = setTimeout(() => socket.destroy(new Error("Redis connect timed out")), REDIS_COMMAND_TIMEOUT_MS);

      socket.setNoDelay(true);
      socket.on("data", (chunk) => this.handleData(chunk));
      const rejectInitialConnect = (error) => {
        clearTimeout(connectTimer);
        reject(error);
      };
      socket.once("error", rejectInitialConnect);
      socket.on("error", (error) => this.rejectPending(error));
      socket.on("close", () => {
        clearTimeout(connectTimer);
        this.socket = null;
        this.rejectPending(new Error("Redis connection closed"));
      });
      socket.once("connect", async () => {
        clearTimeout(connectTimer);
        socket.off("error", rejectInitialConnect);
        this.socket = socket;
        try {
          await this.authenticate();
          await this.selectDatabase();
          resolve();
        } catch (error) {
          socket.destroy();
          reject(error);
        }
      });
    }).finally(() => {
      this.connecting = null;
    });

    return this.connecting;
  }

  async authenticate() {
    if (!this.url.password) return;
    const username = decodeURIComponent(this.url.username || "");
    const password = decodeURIComponent(this.url.password);
    await this.rawCommand(username ? ["AUTH", username, password] : ["AUTH", password]);
  }

  async selectDatabase() {
    const db = this.url.pathname.replace("/", "");
    if (db) await this.rawCommand(["SELECT", db]);
  }

  rawCommand(args) {
    return new Promise((resolve, reject) => {
      if (!this.socket || this.socket.destroyed) {
        reject(new Error("Redis is not connected"));
        return;
      }
      this.queue.push({ resolve, reject });
      this.socket.write(encodeCommand(args));
    });
  }

  handleData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.queue.length) {
      const parsed = parseResponse(this.buffer);
      if (!parsed) return;
      this.buffer = this.buffer.subarray(parsed.offset);
      const pending = this.queue.shift();
      if (parsed.error) pending.reject(parsed.error);
      else pending.resolve(parsed.value);
    }
  }

  rejectPending(error) {
    while (this.queue.length) {
      this.queue.shift().reject(error);
    }
  }

  disconnect() {
    if (this.socket && !this.socket.destroyed) this.socket.destroy();
    this.socket = null;
  }
}

function encodeCommand(args) {
  const chunks = [Buffer.from(`*${args.length}\r\n`)];
  for (const arg of args) {
    const value = Buffer.from(String(arg));
    chunks.push(Buffer.from(`$${value.length}\r\n`), value, Buffer.from("\r\n"));
  }
  return Buffer.concat(chunks);
}

function parseResponse(buffer, offset = 0) {
  if (offset >= buffer.length) return null;
  const marker = String.fromCharCode(buffer[offset]);
  const lineEnd = buffer.indexOf("\r\n", offset + 1);
  if (lineEnd === -1) return null;
  const line = buffer.toString("utf8", offset + 1, lineEnd);
  const nextOffset = lineEnd + 2;

  if (marker === "+") return { value: line, offset: nextOffset };
  if (marker === "-") return { error: new Error(line), offset: nextOffset };
  if (marker === ":") return { value: Number(line), offset: nextOffset };
  if (marker === "$") {
    const length = Number(line);
    if (length === -1) return { value: null, offset: nextOffset };
    const valueStart = nextOffset;
    const valueEnd = valueStart + length;
    if (buffer.length < valueEnd + 2) return null;
    return { value: buffer.toString("utf8", valueStart, valueEnd), offset: valueEnd + 2 };
  }
  if (marker === "*") {
    const count = Number(line);
    if (count === -1) return { value: null, offset: nextOffset };
    const values = [];
    let cursor = nextOffset;
    for (let index = 0; index < count; index += 1) {
      const parsed = parseResponse(buffer, cursor);
      if (!parsed) return null;
      if (parsed.error) return parsed;
      values.push(parsed.value);
      cursor = parsed.offset;
    }
    return { value: values, offset: cursor };
  }
  return { error: new Error("Unsupported Redis response"), offset: buffer.length };
}

const memoryStore = createMemoryStore();
export const cache = env.REDIS_URL ? createRedisStore(env.REDIS_URL, memoryStore) : memoryStore;

export function cacheMiddleware(ttlMs = 60_000) {
  return async (req, res, next) => {
    if (env.NODE_ENV === "test") {
      next();
      return;
    }

    const key = `${req.method}:${req.originalUrl}`;
    try {
      const cached = await cache.get(key);
      if (cached) {
        res.json(cached);
        return;
      }
    } catch (error) {
      console.warn("Cache lookup failed:", error.message);
    }

    const originalJson = res.json.bind(res);
    res.json = (data) => {
      if (data?.success) cache.set(key, data, ttlMs);
      return originalJson(data);
    };
    next();
  };
}
