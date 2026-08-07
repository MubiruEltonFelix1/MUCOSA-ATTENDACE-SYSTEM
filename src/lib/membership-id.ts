export const MEMBERSHIP_PREFIX = "COMP";

/**
 * Builds a membership ID like COMP-2026-0001.
 */
export function buildMembershipId(sequence: number, year: number): string {
  return `${MEMBERSHIP_PREFIX}-${year}-${String(sequence).padStart(4, "0")}`;
}

export function membershipYear(): number {
  return new Date().getFullYear();
}
