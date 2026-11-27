import "server-only";
import { getCurrentAuthContext } from "@/lib/auth/session";
import {
  type AuthUserContext,
  type ClubMembershipScope,
  getOrganizingClubMembership,
} from "@/lib/permissions/policy";

/**
 * Returns the authenticated organizing club member user and membership context
 * for /member/* RSC pages, or null so member/layout.tsx cleanly handles login
 * redirects and strict Access Denied rendering during parallel evaluation.
 */
export async function getMemberPageContext(): Promise<{
  user: AuthUserContext;
  membership: ClubMembershipScope;
} | null> {
  const auth = await getCurrentAuthContext();
  if (!auth) return null;
  const membership = getOrganizingClubMembership(auth.user);
  if (!membership) return null;
  return { user: auth.user, membership };
}
