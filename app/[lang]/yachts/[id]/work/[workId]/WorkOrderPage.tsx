"use client";

import { HandHelping, Pencil, Wrench } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useLanguage } from "../../../../../components/LanguageProvider";
import { RecordPhotos } from "../../../../../components/RecordPhotos";
import {
  Button,
  ButtonLink,
  IconButton,
  TextButton,
} from "../../../../../components/ui/Button";
import {
  Card,
  CardBody,
  Facts,
  Pill,
  WrittenText,
} from "../../../../../components/ui/Card";
import { Segments } from "../../../../../components/ui/Form";
import {
  ActionRow,
  Page,
  PageHeader,
  Stack,
} from "../../../../../components/ui/Page";
import { EmptyState, Loading, Note } from "../../../../../components/ui/State";
import { WorkDue } from "../../../../../components/WorkRow";
import { formatDay, formatMoment } from "../../../../../lib/dates";
import { failureText } from "../../../../../lib/failureText";
import { notify } from "../../../../../lib/feedback";
import {
  memberApi,
  refreshMemberData,
  useMemberData,
} from "../../../../../lib/memberApi";
import {
  kindLabels,
  priorityLabels,
  statusLabels,
} from "../../../../../lib/workLabels";
import { departmentLabel } from "../../../../../lib/yachtLabels";
import { placeLabel } from "../../../../../lib/yachtPlaces";
import {
  isWorkLate,
  maximumWorkPhotos,
  workStatuses,
  type WorkOrderPage as WorkOrderData,
  type WorkStatus,
} from "../../../../../lib/yachtWork";
import { YachtProblem } from "../../YachtProblem";
import { WorkDialog } from "../WorkDialog";
import { FinishWorkDialog } from "./FinishWorkDialog";
import { WorkHistory } from "./WorkHistory";

const copy = {
  en: {
    list: "Defects and work",
    edit: "Edit",
    status: "How far is it?",
    finished: (name: string, at: string) =>
      name ? `Finished by ${name}, ${at}` : `Finished, ${at}`,
    details: "Details",
    priority: "Priority",
    person: "Who does it",
    nobody: "Nobody yet",
    takeOn: "I will do it",
    giveBack: "Give it back",
    due: "To be done by",
    place: "Place",
    department: "Department",
    reported: "Written by",
    goneTitle: "This entry no longer exists",
    goneText: "Somebody has deleted it in the meantime.",
  },
  tr: {
    list: "Arızalar ve işler",
    edit: "Düzenle",
    status: "Ne durumda?",
    finished: (name: string, at: string) =>
      name ? `${name} bitirdi, ${at}` : `Bitti, ${at}`,
    details: "Ayrıntılar",
    priority: "Öncelik",
    person: "Kim yapıyor",
    nobody: "Henüz kimse",
    takeOn: "Ben yapacağım",
    giveBack: "Bırak",
    due: "Son gün",
    place: "Yer",
    department: "Departman",
    reported: "Yazan",
    goneTitle: "Bu kayıt artık yok",
    goneText: "Bu arada biri onu silmiş.",
  },
} as const;

/** One defect or work: how far it is, and everything about it. */
export function WorkOrderPage() {
  const params = useParams();
  const yachtId = String(params?.id || "");
  const workId = String(params?.workId || "");
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const address = `/api/yachts/${yachtId}/work/${workId}`;
  const list = `/yachts/${yachtId}/work`;
  const { data, error, reload, change } = useMemberData<WorkOrderData>(
    address,
    { refreshSeconds: 60 },
  );
  const [window, setWindow] = useState<"edit" | "finish" | null>(null);
  const [saving, setSaving] = useState(false);

  if (!data || error?.code === "work_not_found") {
    return (
      <Page width="narrow" busy={!error}>
        {!error ? (
          <>
            <PageHeader title={c.list} back={{ href: list, label: c.list }} />
            <Loading />
          </>
        ) : error.code === "work_not_found" ? (
          <EmptyState
            icon={Wrench}
            level={1}
            title={c.goneTitle}
            action={
              <ButtonLink tone="primary" href={list}>
                {c.list}
              </ButtonLink>
            }
          >
            {c.goneText}
          </EmptyState>
        ) : (
          <YachtProblem error={error} onRetry={() => void reload()} />
        )}
      </Page>
    );
  }

  const { work, me } = data;
  const isMine = Boolean(work.personId) && work.personId === me.profileId;
  const renew = () => refreshMemberData(`/api/yachts/${yachtId}`);

  /** Shows it at once; when it was not saved, the page is as before. */
  async function save(
    body: { status?: WorkStatus; personId?: string },
    shown: Partial<WorkOrderData["work"]>,
  ) {
    change((current) => ({ ...current, work: { ...current.work, ...shown } }));
    setSaving(true);
    try {
      await memberApi(address, { method: "PATCH", body });
    } catch (failure) {
      notify.error(failureText(failure, language));
    } finally {
      setSaving(false);
      renew();
    }
  }

  function setStatus(status: WorkStatus) {
    if (status === work.status || saving) return;
    if (status === "done") setWindow("finish");
    else void save({ status }, { status, doneAt: null });
  }

  return (
    <Page width="narrow">
      <PageHeader
        title={work.title}
        description={[`#${work.number}`, kindLabels[work.kind][language]].join(
          " · ",
        )}
        back={{ href: list, label: c.list }}
        actions={
          work.mayEdit ? (
            <IconButton
              icon={Pencil}
              label={c.edit}
              outlined
              onClick={() => setWindow("edit")}
            />
          ) : null
        }
      />
      <Stack>
        <Card title={c.status}>
          <Segments
            label={c.status}
            value={work.status}
            options={workStatuses.map((value) => ({
              value,
              label: statusLabels[value][language],
            }))}
            onChange={setStatus}
          />
          <CardBody>
            <Facts
              items={[
                {
                  label: c.person,
                  value: (
                    <ActionRow>
                      <span>{work.personName || c.nobody}</span>
                      {isMine && work.status !== "done" ? (
                        <TextButton
                          disabled={saving}
                          onClick={() =>
                            void save(
                              { personId: "" },
                              { personId: "", personName: "" },
                            )
                          }
                        >
                          {c.giveBack}
                        </TextButton>
                      ) : null}
                    </ActionRow>
                  ),
                },
                {
                  label: c.priority,
                  value: (
                    <Pill
                      tone={
                        {
                          normal: "neutral",
                          high: "warning",
                          urgent: "danger",
                        }[work.priority] as "neutral" | "warning" | "danger"
                      }
                    >
                      {priorityLabels[work.priority][language]}
                    </Pill>
                  ),
                },
                {
                  label: c.due,
                  value: isWorkLate(work) ? (
                    <WorkDue work={work} />
                  ) : (
                    formatDay(work.dueDate, language)
                  ),
                },
                { label: c.place, value: placeLabel(work.place, language) },
                {
                  label: c.department,
                  value: departmentLabel(work.department, language),
                },
                {
                  label: c.reported,
                  value: [
                    work.createdBy,
                    formatMoment(work.createdAt, language),
                  ]
                    .filter(Boolean)
                    .join(", "),
                },
              ]}
            />
            {!work.personId && work.status !== "done" && me.profileId ? (
              <Button
                wide
                icon={HandHelping}
                disabled={saving}
                onClick={() =>
                  void save(
                    { personId: me.profileId },
                    {
                      personId: me.profileId,
                      personName:
                        data.people.find(
                          ({ profileId }) => profileId === me.profileId,
                        )?.name || "",
                    },
                  )
                }
              >
                {c.takeOn}
              </Button>
            ) : null}
          </CardBody>
        </Card>

        {work.status === "done" ? (
          <Note
            tone="success"
            title={c.finished(work.doneBy, formatMoment(work.doneAt, language))}
          >
            {work.outcome ? <WrittenText>{work.outcome}</WrittenText> : null}
          </Note>
        ) : null}

        {work.details ? (
          <Card title={c.details}>
            <CardBody>
              <WrittenText>{work.details}</WrittenText>
            </CardBody>
          </Card>
        ) : null}

        <RecordPhotos
          yachtId={yachtId}
          workId={workId}
          stage={work.status === "done" ? "after" : "before"}
          photos={work.photos}
          most={maximumWorkPhotos}
          onChanged={renew}
        />

        <WorkHistory address={address} notes={work.notes} onChanged={renew} />
      </Stack>

      {window === "edit" ? (
        <WorkDialog
          help={{ ...data, yachtId }}
          work={work}
          onClose={() => setWindow(null)}
          onSaved={renew}
          onDeleted={() => {
            router.replace(list);
            renew();
          }}
        />
      ) : null}
      {window === "finish" ? (
        <FinishWorkDialog
          yachtId={yachtId}
          workId={workId}
          onClose={() => setWindow(null)}
          onDone={renew}
        />
      ) : null}
    </Page>
  );
}
