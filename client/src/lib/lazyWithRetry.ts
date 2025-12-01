import React from "react";

export function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  options: { retries?: number; delayMs?: number } = {},
) {
  const { retries = 2, delayMs = 500 } = options;

  return React.lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
    throw lastError as Error;
  });
}

