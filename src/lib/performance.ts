export async function withPerformanceTiming<T>(
  label: string,
  operation: () => Promise<T>,
): Promise<T> {
  const startedAt = Date.now();
  try {
    return await operation();
  } finally {
    if (process.env.NODE_ENV !== "production" || process.env.DEBUG_PERFORMANCE === "true") {
      console.info(`[performance] ${label}: ${Date.now() - startedAt}ms`);
    }
  }
}
