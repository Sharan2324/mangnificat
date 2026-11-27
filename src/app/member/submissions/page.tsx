import { type MediaAssetOption } from "@/components/admin/admin-ui";
import {
  type MemberGallerySubmissionRow,
  type MemberMemorySubmissionRow,
  MemberSubmissionsClient,
} from "@/components/member/MemberSubmissionsClient";
import { getMemberPageContext } from "@/lib/auth/member-page";
import { listSubmissionsForClubMember } from "@/server/services/club-portal.service";

export const dynamic = "force-dynamic";

export default async function MemberSubmissionsPage() {
  const ctx = await getMemberPageContext();
  if (!ctx) return null;

  const data = await listSubmissionsForClubMember(ctx.user);

  return (
    <MemberSubmissionsClient
      initialGallery={
        JSON.parse(JSON.stringify(data.galleryItems)) as MemberGallerySubmissionRow[]
      }
      initialMemories={
        JSON.parse(JSON.stringify(data.memoryItems)) as MemberMemorySubmissionRow[]
      }
      initialAssets={JSON.parse(JSON.stringify(data.mediaAssets)) as MediaAssetOption[]}
      events={data.events}
    />
  );
}
