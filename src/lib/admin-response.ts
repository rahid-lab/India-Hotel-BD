function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readAdminResponse<T extends object>(
  response: Response,
  fallbackMessage: string,
): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  const apiError = isRecord(body) && typeof body.error === "string" ? body.error : "";

  if (!response.ok) {
    throw new Error(apiError || `${fallbackMessage} (HTTP ${response.status})`);
  }
  if (!isRecord(body)) {
    throw new Error(`${fallbackMessage} সার্ভার থেকে সঠিক JSON উত্তর পাওয়া যায়নি।`);
  }
  if (apiError) throw new Error(apiError);

  return body as T;
}
