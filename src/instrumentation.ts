import type { Instrumentation } from "next";
import { logger } from "@/lib/logging/logger";

export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { runStartupValidation } = await import("@/lib/env");
    runStartupValidation();
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context
) => {
  const digest =
    typeof err === "object" && err !== null && "digest" in err
      ? String(err.digest)
      : undefined;

  logger.error("Unhandled Next.js request error", {
    routePath: context.routePath,
    routeType: context.routeType,
    method: request.method,
    path: request.path,
    digest,
    error: err,
  });
};
