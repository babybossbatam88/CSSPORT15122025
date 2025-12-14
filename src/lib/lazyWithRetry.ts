import React from "react";

export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  options: { retries?: number; delayMs?: number } = {},
) {
  const { retries = 4, delayMs = 500 } = options;

  return React.lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        const backoff = Math.min(delayMs * 2 ** attempt, 4000);
        await new Promise((resolve) => setTimeout(resolve, backoff));
      }
    }
    throw lastError as Error;
  });
}

export async function preload(factory: () => Promise<{ default: any }>): Promise<void> {
  try {
    await factory();
  } catch {}
}

