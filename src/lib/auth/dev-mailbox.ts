import "server-only";
import { isTestEndpointsEnabled } from "@/lib/env";

export interface DevInvitationMessage {
  invitationId: string;
  email: string;
  roleKey: string;
  rawToken: string;
  acceptPath: string;
  createdAt: string;
  expiresAt: string;
}

const globalForMailbox = globalThis as unknown as {
  devInvitationMailbox?: DevInvitationMessage[];
};

function getBuffer(): DevInvitationMessage[] {
  if (!globalForMailbox.devInvitationMailbox) {
    globalForMailbox.devInvitationMailbox = [];
  }
  return globalForMailbox.devInvitationMailbox;
}

export function recordDevInvitationDelivery(
  entry: Omit<DevInvitationMessage, "createdAt">
): void {
  if (!isTestEndpointsEnabled()) {
    return;
  }

  const list = getBuffer();
  list.unshift({
    ...entry,
    createdAt: new Date().toISOString(),
  });
  if (list.length > 50) {
    list.length = 50;
  }
}

export function listDevInvitationDeliveries(
  email?: string
): DevInvitationMessage[] {
  if (!isTestEndpointsEnabled()) {
    return [];
  }
  const list = getBuffer();
  if (!email) {
    return [...list];
  }
  const normalized = email.trim().toLowerCase();
  return list.filter((item) => item.email === normalized);
}

export function clearDevInvitationDeliveries(): void {
  if (globalForMailbox.devInvitationMailbox) {
    globalForMailbox.devInvitationMailbox.length = 0;
  }
}
