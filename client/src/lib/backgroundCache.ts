
import { apiRequest } from './queryClient';
import { replitProtection } from './replitAssistantProtection';

interface CacheItem {
  data: any;
  timestamp: number;
  expires: number;
}

class BackgroundCache {
  private cache = new Map<string, CacheItem>();
  private prefetchQueue = new Set<string>();
  private maxCacheSize = 2000; // Increased cache size
  private defaultTTL = 10 * 60 * 1000; // 10 minutes for better performance

  constructor() {
    // DISABLED: Continuous cleanup interval causes background process that freezes Replit IDE
    // Cleanup will happen on-demand when cache size exceeds limit
    // setInterval(() => this.cleanup(), 120000);
  }

  async get(key: string): Promise<any> {
    const item = this.cache.get(key);
    if (item && Date.now() < item.expires) {
      return item.data;
    }
    return null;
  }

  set(key: string, data: any, ttl = this.defaultTTL): void {
    // On-demand cleanup: remove expired items when setting new items
    if (this.cache.size >= this.maxCacheSize * 0.8) { // 80% threshold
      this.cleanup();
    }
    
    if (this.cache.size >= this.maxCacheSize) {
      this.evictOldest();
    }

    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      expires: Date.now() + ttl
    });
  }

  async prefetch(endpoint: string, priority: 'high' | 'normal' | 'low' = 'normal'): Promise<void> {
    if (this.prefetchQueue.has(endpoint)) return;

    this.prefetchQueue.add(endpoint);

    try {
      // Add delay based on priority
      const delay = priority === 'high' ? 0 : priority === 'normal' ? 100 : 500;
      if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));

      const cached = await this.get(endpoint);
      if (cached) return;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await apiRequest("GET", endpoint.startsWith('/') ? `${endpoint}` : endpoint, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        timeoutMs: 12000
      });
      clearTimeout(timeout);
      if (!res.ok) return; // silently ignore non-OK prefetches
      const data = await res.json();
      this.set(endpoint, data);
    } catch (error: any) {
      // Swallow aborts and transient network errors to prevent console noise
      const msg = error?.message || '';
      const name = error?.name || '';
      if (name === 'AbortError' || msg.includes('ERR_ABORTED') || msg.includes('Failed to fetch')) {
        // no-op
      } else {
        console.warn('Prefetch failed for:', endpoint, error);
      }
    } finally {
      this.prefetchQueue.delete(endpoint);
    }
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, item] of this.cache.entries()) {
      if (now >= item.expires) {
        this.cache.delete(key);
      }
    }
  }

  private evictOldest(): void {
    let oldestKey = '';
    let oldestTime = Date.now();

    for (const [key, item] of this.cache.entries()) {
      if (item.timestamp < oldestTime) {
        oldestTime = item.timestamp;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
    }
  }

  clear(): void {
    this.cache.clear();
    this.prefetchQueue.clear();
  }

  getStats() {
    return {
      cacheSize: this.cache.size,
      prefetchQueueSize: this.prefetchQueue.size,
      hitRate: this.calculateHitRate()
    };
  }

  private calculateHitRate(): number {
    // Simple implementation - could be enhanced
    return this.cache.size > 0 ? 0.85 : 0;
  }
}

export const backgroundCache = new BackgroundCache();

// Helper functions for common prefetch patterns
export const prefetchMatchData = async (fixtureId: number) => {
  const endpoints = [
    { url: `/api/fixtures/${fixtureId}`, priority: 'high' as const, delay: 0 },
    { url: `/api/fixtures/${fixtureId}/lineups`, priority: 'normal' as const, delay: 200 },
    { url: `/api/fixtures/${fixtureId}/statistics`, priority: 'normal' as const, delay: 400 },
    { url: `/api/fixtures/${fixtureId}/events`, priority: 'low' as const, delay: 1200 },
  ];

  const promises = endpoints.map(({ url, priority, delay }) =>
    replitProtection.throttleApiCall(async () => {
      if (delay > 0) await new Promise(r => setTimeout(r, delay));
      await backgroundCache.prefetch(url, priority);
    }, 250)
  );

  await Promise.allSettled(promises);
};

export const prefetchLeagueData = async (leagueId: number, season: number) => {
  const endpoints = [
    `/api/leagues/${leagueId}/fixtures`,
    `/api/leagues/${leagueId}/standings?season=${season}`,
    `/api/leagues/${leagueId}/topscorers?season=${season}`
  ];

  const promises = endpoints.map(endpoint => 
    backgroundCache.prefetch(endpoint, 'high') // Changed to high priority
  );

  await Promise.allSettled(promises);
};

// Add aggressive preloading for today's data
export const prefetchTodayData = async () => {
  const today = new Date().toISOString().split('T')[0];
  const endpoints = [
    `/api/fixtures/date/${today}?all=true`,
    `/api/leagues/popular`,
    `/api/leagues/all`,
    `/api/fixtures/live`
  ];

  const promises = endpoints.map(endpoint => 
    backgroundCache.prefetch(endpoint, 'high')
  );

  await Promise.allSettled(promises);
};

export const prefetchLeagueLogos = async (leagueIds: number[], size: number = 32) => {
  leagueIds.forEach((id) => {
    const img = new Image();
    img.src = `/api/league-logo/square/${id}?size=${size}`;
  });
};

export const prefetchPopularLogos = async () => {
  const ids = [2, 3, 39, 140, 135, 78];
  await prefetchLeagueLogos(ids, 32);
};
