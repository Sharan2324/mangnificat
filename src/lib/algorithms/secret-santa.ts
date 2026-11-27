import crypto from "node:crypto";

export interface SecretSantaPairing {
  giverId: string;
  receiverId: string;
}

/**
 * Generates a cryptographically shuffled cyclic derangement (no participant is
 * paired with themselves, and every giver/receiver appears exactly once).
 * Uses Sattolo's algorithm with Node's crypto.randomInt.
 */
export function generateSecretSantaDerangement(
  participantIds: readonly string[]
): SecretSantaPairing[] {
  const uniqueIds = Array.from(new Set(participantIds));
  if (uniqueIds.length !== participantIds.length) {
    throw new Error("Duplicate participant IDs are not allowed in matching");
  }
  if (uniqueIds.length < 2) {
    throw new Error(
      "At least 2 participants are required to generate Secret Santa pairings"
    );
  }

  // First uniformly permute order, then apply Sattolo's cyclic shift so index i
  // never maps to itself and all cycle distributions avoid self-assignments.
  const receivers = [...uniqueIds];
  for (let i = receivers.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i);
    const tmp = receivers[i]!;
    receivers[i] = receivers[j]!;
    receivers[j] = tmp;
  }

  const pairs: SecretSantaPairing[] = uniqueIds.map((giverId, idx) => ({
    giverId,
    receiverId: receivers[idx]!,
  }));

  // Defense-in-depth bijection & derangement invariant check
  const seenReceivers = new Set<string>();
  for (const pair of pairs) {
    if (pair.giverId === pair.receiverId) {
      throw new Error("Invalid Secret Santa self-match detected");
    }
    if (seenReceivers.has(pair.receiverId)) {
      throw new Error("Duplicate receiver detected in Secret Santa match");
    }
    seenReceivers.add(pair.receiverId);
  }

  return pairs;
}
