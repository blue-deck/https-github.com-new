import type { ReactNode } from "react";
import { YachtFrame } from "./YachtFrame";

export default function YachtLayout({ children }: { children: ReactNode }) {
  return <YachtFrame>{children}</YachtFrame>;
}
