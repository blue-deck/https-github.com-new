"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";

/** What the browser knows about this page, and ways to the other ones. */
export function Trial({ page }: { page: string }) {
  const params = useParams();
  const address = usePathname();
  return (
    <>
      <h1>{page}</h1>
      <p id="known" suppressHydrationWarning>
        {JSON.stringify({ address, params })}
      </p>
      <p>
        <Link href="/language-trial">start</Link>{" "}
        <Link href="/language-trial/second">second</Link>{" "}
        <Link href="/language-trial/item/12">item 12</Link>{" "}
        <Link href="/language-trial/made/34">made 34</Link>{" "}
        <Link href="/language-trial/made/0">made 0</Link>{" "}
        <Link href="/language-trial/nowhere">nowhere</Link>
      </p>
    </>
  );
}
