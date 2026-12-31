"use client";

import {
  Anchor,
  BatteryCharging,
  Cable,
  Cog,
  Compass,
  CookingPot,
  Droplets,
  LifeBuoy,
  Sailboat,
  Ship,
  Snowflake,
  Waves,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { dueText, serviceLabel } from "../lib/careTexts";
import { localDay } from "../lib/checklists";
import {
  serviceState,
  type EquipmentKind,
  type Service,
  type ServiceState,
} from "../lib/yachtCare";
import { useLanguage } from "./LanguageProvider";
import { Pill, Row, type Tone } from "./ui/Card";

export const equipmentIcons: Record<EquipmentKind, LucideIcon> = {
  engine: Cog,
  generator: Zap,
  gearbox: Cable,
  electrical: BatteryCharging,
  water: Droplets,
  climate: Snowflake,
  navigation: Compass,
  safety: LifeBuoy,
  anchoring: Anchor,
  tender: Ship,
  rigging: Sailboat,
  hull: Waves,
  galley: CookingPot,
  other: Wrench,
};

export const serviceTones: Record<ServiceState, Tone> = {
  late: "danger",
  soon: "warning",
  unknown: "info",
  later: "neutral",
};

type Standing = Pick<
  Service,
  "title" | "everyHours" | "nextDueOn" | "nextDueHours"
>;

/** One service in a list, and when it has to be done. */
export function ServiceRow({
  service,
  hours,
  kind,
  detail,
  ...target
}: {
  service: Standing;
  /** What the hour meter of its machine shows. */
  hours: number | null;
  kind: EquipmentKind;
  detail: string;
} & ({ href: string } | { onClick: () => void })) {
  const { language } = useLanguage();
  const today = localDay();
  const state = serviceState(service, hours, today);
  const tone = serviceTones[state];
  return (
    <Row
      icon={equipmentIcons[kind]}
      tone={tone === "neutral" ? undefined : tone}
      title={serviceLabel(service.title, language)}
      detail={detail}
      trailing={
        <Pill tone={tone}>
          {dueText(service, hours, state, language, today)}
        </Pill>
      }
      {...target}
    />
  );
}
