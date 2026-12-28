"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { readNextPage } from "../../lib/signIn";
import { useSignedInUser } from "../../lib/signedInUser";
import { storedSessionHasEnded } from "../../lib/webBrowserSession";
import { Page, PageHeader } from "../ui/Page";
import styles from "./signin.module.css";

/**
 * The frame of the pages somebody sees before logging in. With `forGuests` a
 * member who is logged in already goes on to the page they wanted.
 */
export function SignInPage({
  title,
  description,
  back,
  below,
  forGuests,
  children,
}: {
  title: string;
  description?: string;
  back?: { href: string; label: string };
  below?: ReactNode;
  forGuests?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const user = useSignedInUser();
  const asked = useRef(false);

  useEffect(() => {
    // Only who arrives as a member is sent on, not who has just logged in.
    if (!forGuests || user === null || asked.current) return;
    asked.current = true;
    if (user && !storedSessionHasEnded()) router.replace(readNextPage());
  }, [forGuests, router, user]);

  return (
    <Page width="form">
      <div
        className={styles.page}
        data-leaving={(forGuests && user !== "") || undefined}
      >
        <PageHeader title={title} description={description} back={back} />
        {children}
        {below ? <p className={styles.below}>{below}</p> : null}
      </div>
    </Page>
  );
}

/** Goes into every form that anybody can send. The service reads `website`. */
export function RobotTrap() {
  return (
    <input
      name="website"
      className={styles.trap}
      tabIndex={-1}
      autoComplete="off"
      aria-hidden
    />
  );
}
