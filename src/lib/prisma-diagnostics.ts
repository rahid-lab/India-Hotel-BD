import { Prisma } from "@prisma/client";

function redactDatabaseUrls(message: string) {
  return message.replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[REDACTED_DATABASE_URL]");
}

export function getPrismaErrorDetails(error: unknown) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return { code: error.code, message: redactDatabaseUrls(error.message) };
  }

  if (error instanceof Prisma.PrismaClientInitializationError) {
    return {
      code: error.errorCode || "PRISMA_INITIALIZATION_ERROR",
      message: redactDatabaseUrls(error.message),
    };
  }

  if (error instanceof Error) {
    const code = "code" in error && typeof error.code === "string" ? error.code : null;
    return { code, message: redactDatabaseUrls(error.message) };
  }

  return { code: null, message: redactDatabaseUrls(String(error)) };
}
