export type AffiliatePortalAccess = "FULL" | "STATUS_ONLY" | "DENIED";

export function getAffiliatePortalAccess(status: string): AffiliatePortalAccess {
  switch (status) {
    case "APPROVED":
      return "FULL";
    case "PENDING":
    case "REJECTED":
    case "SUSPENDED":
      return "STATUS_ONLY";
    default:
      return "DENIED";
  }
}

export function canAffiliateSignIn(
  status: string,
  activatedAt: Date | null,
  passwordHash: string | null,
): boolean {
  return getAffiliatePortalAccess(status) !== "DENIED" && activatedAt !== null && Boolean(passwordHash);
}
