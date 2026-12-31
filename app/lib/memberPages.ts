/** Areas that need a login. Everybody can open all other pages. */
export const memberPages = [
  "/admin",
  "/crew",
  "/dashboard",
  "/messages",
  "/notifications",
  "/profile",
  "/settings",
  "/yachts",
] as const;

export function isMemberPage(pathname: string) {
  return memberPages.some(
    (page) => pathname === page || pathname.startsWith(`${page}/`),
  );
}
