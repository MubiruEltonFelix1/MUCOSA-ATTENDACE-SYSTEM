/**
 * Builds a membership ID like COMP-2026-0001. The prefix is configurable
 * (stored in settings) so each association can use its own.
 */
export function buildMembershipId(sequence: number, year: number, prefix = "COMP"): string {
  return `${prefix}-${year}-${String(sequence).padStart(4, "0")}`;
}

export function membershipYear(): number {
  return new Date().getFullYear();
}

/**
 * The membership year the next renewal campaign targets.
 */
export function nextMembershipYear(): number {
  return new Date().getFullYear() + 1;
}
