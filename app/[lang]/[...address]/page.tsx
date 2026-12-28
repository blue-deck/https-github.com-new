import { notFound } from "next/navigation";

/** An address nobody knows gets the page for it, in the right language. */
export default function UnknownPage() {
  notFound();
}
