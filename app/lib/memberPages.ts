/** Areas that need a login. Everybody can open all other pages. */
export const memberPages = [
  "/admin",
  "/crew",
  "/dashboard",
  "/find-crew/saved",
  "/hiring",
  "/messages",
  "/my-blue",
  "/notifications",
  "/portal",
  "/profile",
  "/settings",
  "/yachts",
] as const;

export function isMemberPage(pathname: string) {
  return memberPages.some(
    (page) => pathname === page || pathname.startsWith(`${page}/`),
  );
}
