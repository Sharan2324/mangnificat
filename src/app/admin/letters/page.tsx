import { LettersModerationManager } from "@/components/admin/LettersModerationManager";
import { getAdminPageUser } from "@/lib/auth/admin-page";
import { recordAuditLog } from "@/server/services/audit.service";
import { listLettersForModeration } from "@/server/services/letter.service";

export const dynamic = "force-dynamic";

export default async function AdminLettersPage() {
  const user = await getAdminPageUser();
  if (!user) return null;

  const letters = await listLettersForModeration(user);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.roles.join(","),
    action: "letter.moderation_page_viewed",
    targetType: "UnsentLetter",
    targetId: "ALL",
    metadata: { count: letters.length },
  });

  return (
    <LettersModerationManager
      initialLetters={letters.map((l) => ({
        ...l,
        moderatedAt: l.moderatedAt ? l.moderatedAt.toISOString() : null,
        publishedAt: l.publishedAt ? l.publishedAt.toISOString() : null,
        createdAt: l.createdAt.toISOString(),
      }))}
    />
  );
}
