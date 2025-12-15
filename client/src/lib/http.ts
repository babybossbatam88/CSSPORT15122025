export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD";

export interface RequestOptions {
  params?: Record<string, string | number | boolean | null | undefined>;
  data?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  retries?: number;
}

let active = 0;
const maxConcurrent = 6;
const waitQueue: Array<() => void> = [];

function acquire(): Promise<void> {
  if (active < maxConcurrent) {
    active++;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    waitQueue.push(() => {
      active++;
      resolve();
    });
  });
}

function release() {
  active = Math.max(0, active - 1);
  const next = waitQueue.shift();
  if (next) next();
}

function backoff(attempt: number) {
  const base = Math.min(1000 * 2 ** attempt, 30000);
  const jitter = Math.floor(Math.random() * 300);
  return new Promise((r) => setTimeout(r, base + jitter));
}

function buildUrl(url: string, params?: RequestOptions["params"]) {
  const origin = typeof window !== "undefined" ? window.location.origin : "http://0.0.0.0:5000";
  const normalized = url.startsWith("/") ? `${origin}${url}` : url;
  if (!params) return normalized;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    sp.append(k, String(v));
  }
  const q = sp.toString();
  return q ? `${normalized}?${q}` : normalized;
}

export async function httpRequest(method: HttpMethod, url: string, options: RequestOptions = {}): Promise<Response> {
  await acquire();
  const { params, data, headers = {}, signal, timeoutMs = 15000, retries = 2 } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    if (!controller.signal.aborted) controller.abort();
  }, timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort);
  const requestUrl = buildUrl(url, params);
  const body = method === "GET" || method === "HEAD" ? undefined : data !== undefined ? JSON.stringify(data) : undefined;
  const init: RequestInit = {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    credentials: "include",
    mode: "cors",
    body,
    signal: controller.signal,
  };
  let lastError: unknown;
  try {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(requestUrl, init);
        if (res.status === 429 || (res.status >= 500 && res.status < 600)) {
          if (attempt < retries) {
            await backoff(attempt);
            continue;
          }
        }
        return res;
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : "";
        if ((err instanceof Error && err.name === "AbortError") || msg.includes("aborted")) {
          throw err;
        }
        if (attempt < retries) {
          await backoff(attempt);
          continue;
        }
        throw err;
      }
    }
    throw lastError as any;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onAbort);
    release();
  }
}

export async function httpJson<T>(method: HttpMethod, url: string, options: RequestOptions = {}): Promise<T> {
  const res = await httpRequest(method, url, options);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status}: ${text || res.statusText}`);
  }
  return res.json() as Promise<T>;
}

