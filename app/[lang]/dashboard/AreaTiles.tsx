"use client";

import { useLanguage } from "../../components/LanguageProvider";
import { placeOf, type AreaName } from "../../components/site/areas";
import { Tile, Tiles } from "../../components/ui/Tiles";
import { useAccountAccess } from "../../lib/accountAccess";
import type { AdminOverview } from "../../lib/adminReports";
import { useMemberData, type MemberData } from "../../lib/memberApi";
import { unreadAddress, type UnreadOverview } from "../../lib/notifications";
import { areaState, type Known } from "./areaState";

/** Every area of an account, with what there is and what waits in it. */
export function AreaTiles({
  names,
  overview,
}: {
  names: readonly AreaName[];
  overview: Known["overview"];
}) {
  const { language } = useLanguage();
  const { capabilities } = useAccountAccess();
  const unread = answerOf(useMemberData<UnreadOverview>(unreadAddress));
  const administration = answerOf(
    useMemberData<AdminOverview>(
      names.includes("administration") ? "/api/admin/overview" : null,
    ),
  );
  return (
    <Tiles
      label={language === "tr" ? "Alanlarınız" : "Your areas"}
      count={names.length}
    >
      {names.map((name) => {
        const { href, icon, [language]: title } = placeOf(name, capabilities);
        const known = { overview, unread, administration };
        const state = areaState(name, known, language);
        return (
          <Tile
            key={name}
            href={href}
            icon={icon}
            title={title}
            state={state?.text}
            waits={state?.waits}
          />
        );
      })}
    </Tiles>
  );
}

function answerOf<T>({ data, error }: MemberData<T>) {
  return data ?? (error ? null : undefined);
}
