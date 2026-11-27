import "server-only";
import { getCurrentAuthContext } from "@/lib/auth/session";
import { type AuthUserContext, hasRole } from "@/lib/permissions/policy";

/**
 * Returns the authenticated ADMIN user context for Admin Portal RSC pages,
 * returning null so admin/layout.tsx cleanly handles unauthenticated redirects
 * and 403 Access Denied rendering during parallel Next.js layout/page evaluation.
 */
export async function getAdminPageUser(): Promise<AuthUserContext | null> {
  const auth = await getCurrentAuthContext();
  if (!auth || !hasRole(auth.user, "ADMIN")) {
    return null;
  }
  return auth.user;
}
