import "server-only";

import { worksOnBoard } from "./accountRoles";
import {
  brokenRestRules,
  type RestDay,
  type RestMonth,
  type RestPerson,
} from "./restHours";
import type { YachtMember } from "./yachtAccessServer";
import { dayAfter } from "./yachtCare";
import { nextMonth } from "./yachtLogServer";
import { loadNames, loadYachtPeople, text } from "./yachtPeopleServer";

type Row = Record<string, unknown>;

/**
 * The hours of a month, with a week before and after it for the rules that
 * look at seven days. The crew gets the own ones; the captain those of
 * everybody on board, and of whoever wrote some before leaving.
 */
export async function loadRestMonth(
  member: YachtMember,
  month: string,
): Promise<RestMonth[]> {
  const first = `${month}-01`;
  const people = await loadKeepers(member);
  const rows = await loadDays(
    member,
    dayAfter(first, -7),
    dayAfter(nextMonth(month), 6),
    people,
  );
  const { service, yacht, place } = member;
  const agreements = await service
    .from("yacht_rest_months")
    .select("crew_profile_id,confirmed_at,approved_at,approved_by")
    .eq("yacht_id", yacht.id)
    .eq("month", first);
  if (agreements.error) throw agreements.error;
  const agreed = (agreements.data || []) as Row[];

  const known = new Set(people.map(({ profileId }) => profileId));
  const former = [
    ...new Set(
      rows
        .filter((row) => text(row.day).startsWith(month))
        .map((row) => text(row.crew_profile_id)),
    ),
  ].filter((id) => !known.has(id));
  const names = await loadNames(
    service,
    [
      ...rows.map((row) => row.changed_by),
      ...agreed.map((row) => row.approved_by),
    ],
    former,
  );
  const everybody =
    place === "captain"
      ? [
          ...people,
          ...former.map((profileId) => ({
            profileId,
            name: names.profiles.get(profileId) || "",
            position: "",
            onBoard: false,
          })),
        ]
      : people;
  return everybody.map((person) => {
    const agreement = agreed.find(
      (row) => row.crew_profile_id === person.profileId,
    );
    return {
      ...person,
      days: rows
        .filter((row) => row.crew_profile_id === person.profileId)
        .map((row): RestDay => {
          const writer = names.accounts.get(text(row.changed_by)) || "";
          return {
            day: text(row.day),
            work: text(row.work),
            note: text(row.note),
            changedBy: writer === person.name ? "" : writer,
          };
        }),
      agreement: agreement
        ? {
            confirmedAt: text(agreement.confirmed_at) || null,
            approvedAt: text(agreement.approved_at) || null,
            approvedBy: names.accounts.get(text(agreement.approved_by)) || "",
          }
        : null,
    };
  });
}

/** For the overview: who has broken a rule or left out a day lately. */
export async function loadRestStanding(member: YachtMember, today: string) {
  const people = await loadKeepers(member);
  const from = dayAfter(today, -7);
  const rows = await loadDays(member, dayAfter(from, -1), today, people);
  // Whoever has never written hours down does not keep them on BlueDeck.
  const keepers = people.filter(({ profileId }) =>
    rows.some((row) => row.crew_profile_id === profileId),
  );
  let broken = 0;
  let missing = 0;
  for (const { profileId } of keepers) {
    const days = new Map(
      rows
        .filter((row) => row.crew_profile_id === profileId)
        .map((row) => [text(row.day), text(row.work)]),
    );
    if (brokenRestRules(days, from, today).size) broken += 1;
    if (!days.has(dayAfter(today, -1))) missing += 1;
  }
  return { keepers: keepers.length, broken, missing };
}

/** Whoever has hours to write down: everybody who works on board. */
async function loadKeepers(member: YachtMember): Promise<RestPerson[]> {
  const { service, yacht, place, profileId } = member;
  const [people, owner] = await Promise.all([
    loadYachtPeople(service, yacht),
    service
      .from("profiles")
      .select("role")
      .eq("id", yacht.owner_id)
      .maybeSingle(),
  ]);
  if (owner.error) throw owner.error;
  // An owner or a management company runs the yacht from the shore.
  const captainWorks = worksOnBoard(owner.data?.role);
  return people
    .filter(
      (person) =>
        (captainWorks || !person.isCaptain) &&
        (place === "captain" || person.profileId === profileId),
    )
    .map(({ profileId, name, position }) => ({
      profileId,
      name,
      position,
      onBoard: true,
    }));
}

async function loadDays(
  { service, yacht, place }: YachtMember,
  from: string,
  to: string,
  people: readonly RestPerson[],
): Promise<Row[]> {
  const rows: Row[] = [];
  if (place !== "captain" && !people.length) return rows;
  for (;;) {
    const query = service
      .from("yacht_rest_days")
      .select("crew_profile_id,day,work,note,changed_by")
      .eq("yacht_id", yacht.id)
      .gte("day", from)
      .lte("day", to);
    const { data, error } = await (
      place === "captain"
        ? query
        : query.in(
            "crew_profile_id",
            people.map(({ profileId }) => profileId),
          )
    )
      .order("day")
      .order("crew_profile_id")
      .range(rows.length, rows.length + 999);
    if (error) throw error;
    rows.push(...((data || []) as Row[]));
    if ((data || []).length < 1000) return rows;
  }
}
