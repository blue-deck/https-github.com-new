"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { readNextPage } from "../../lib/signIn";
import { useSignedInUser } from "../../lib/signedInUser";
import { hasLastingSession } from "../../lib/webBrowserSession";
import { Page, PageHeader } from "../ui/Page";
import styles from "./signin.module.css";

/**
 * Whoever is logged in goes on to the page they wanted. That can also happen
 * later, in another window: nobody else may log in on top of it here.
 */
export function useMembersGoOn(forGuests = true) {
  const router = useRouter();
  const user = useSignedInUser();

  useEffect(() => {
    if (forGuests && user && hasLastingSession()) {
      router.replace(readNextPage());
    }
  }, [forGuests, router, user]);

  return user;
}

/**
 * The frame of the pages somebody sees before logging in. With `forGuests`
 * members do not stay on it.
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
  const user = useMembersGoOn(Boolean(forGuests));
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
