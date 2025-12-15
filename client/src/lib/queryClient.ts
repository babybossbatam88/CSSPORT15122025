import { QueryClient, QueryCache, MutationCache, QueryFunction } from "@tanstack/react-query";
import { CACHE_STALE_TIMES } from "./constants";
import { CACHE_DURATIONS } from "./cacheConfig";
import { performanceMonitor } from "./performanceMonitor";
import { networkRetry } from "./networkRetry";
import { httpJson, httpRequest } from "./http";
import type { RequestOptions } from "./http";

// Helper to throw error for non-ok responses
async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
}

// Simplified rate limiting for non-central requests
const requestTimestamps = new Map<string, number>();
const MIN_REQUEST_INTERVAL = 600000; // 10 minutes for non-central requests

const checkRateLimit = (key: string) => {
  // Skip rate limiting for central cache keys
  if (key.includes("central-")) return true;

  const now = Date.now();
  const lastRequest = requestTimestamps.get(key);

  if (lastRequest && now - lastRequest < MIN_REQUEST_INTERVAL) {
    return false;
  }

  requestTimestamps.set(key, now);
  return true;
};

// API request helper with improved error handling
export async function apiRequest(method: string, url: string, dataOrOptions?: unknown | undefined): Promise<Response> {
  return httpRequestInternal(method, url, dataOrOptions);
}

async function httpRequestInternal(method: string, url: string, dataOrOptions?: unknown) {
  const isOptions = typeof dataOrOptions === "object" && dataOrOptions !== null && (
    (dataOrOptions as any).signal !== undefined ||
    (dataOrOptions as any).timeoutMs !== undefined ||
    (dataOrOptions as any).headers !== undefined ||
    (dataOrOptions as any).params !== undefined
  );
  const options: RequestOptions = isOptions
    ? (dataOrOptions as RequestOptions)
    : { data: dataOrOptions, timeoutMs: 15000 };
  const merged: RequestOptions = {
    timeoutMs: options.timeoutMs ?? 15000,
    params: options.params,
    data: options.data,
    headers: options.headers,
    signal: options.signal,
    retries: options.retries,
  };
  return httpRequest(method as any, url, merged);
}

// Query function type
type UnauthorizedBehavior = "returnNull" | "throw";
export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey, signal }) => {
    const keyString = Array.isArray(queryKey)
      ? queryKey.join("-")
      : String(queryKey);

    if (!checkRateLimit(keyString)) {
      console.warn("Rate limiting request to:", keyString);
      return null as any;
    }

    try {
      const url = queryKey[0] as string;
      const res = await httpRequest("GET", url, { signal });

      if (unauthorizedBehavior === "returnNull" && res.status === 401) {
        return null;
      }

      await throwIfResNotOk(res);
      return await res.json();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      // Handle AbortError specifically
      if (error instanceof Error && (error.name === 'AbortError' || errorMessage.includes('signal is aborted'))) {
        console.log(`🛑 Query aborted for ${queryKey[0]}: ${errorMessage}`);
        return null as any; // Return null for aborted queries
      }

      if (
        errorMessage.includes("Failed to fetch") ||
        errorMessage.includes("NetworkError") ||
        errorMessage.includes("fetch")
      ) {
        console.warn(
          `🌐 Network issue for query ${queryKey[0]}: ${errorMessage}`,
        );
        return null as any; // Return null for network issues in queries
      }

      console.error(`Query error for ${queryKey[0]}:`, error);
      throw error;
    }
  };

// Query client with configurations
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({
        on401: "throw",
      }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 minutes - data stays fresh
      gcTime: 10 * 60 * 1000, // 10 minutes - keep in cache
      retry: (failureCount, error) => {
        // Don't retry timeout errors
        if (
          error?.message?.includes("timeout") ||
          error?.message?.includes("timed out")
        ) {
          return false;
        }
        // Retry other errors up to 2 times
        return failureCount < 2;
      },
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      refetchOnMount: false,
      refetchOnReconnect: false,
      // Prevent memory leaks
      networkMode: "online",
    },
    mutations: {
      retry: (failureCount, error) => {
        // Don't retry timeout errors for mutations either
        if (
          error?.message?.includes("timeout") ||
          error?.message?.includes("timed out")
        ) {
          return false;
        }
        return failureCount < 1;
      },
      retryDelay: 2000,
      networkMode: "online",
    },
  },
  // Increase max query cache size to prevent excessive cleanup
  queryCache: undefined,
  mutationCache: undefined,
});
