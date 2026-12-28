"use client";

import { Save, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CountryField } from "../../../components/CountryField";
import { useLanguage } from "../../../components/LanguageProvider";
import { LocationField } from "../../../components/LocationField";
import { PositionSelect } from "../../../components/PositionSelect";
import { Button } from "../../../components/ui/Button";
import { Card, CardBody } from "../../../components/ui/Card";
import { Choices } from "../../../components/ui/Choices";
import {
  Field,
  FieldPair,
  Fields,
  FormActions,
  FormError,
  InputGroup,
  MoreFields,
} from "../../../components/ui/Form";
import { Stack } from "../../../components/ui/Page";
import { localDay } from "../../../lib/checklists";
import { countryOptionFromNationalityValue } from "../../../lib/countries";
import { notify } from "../../../lib/feedback";
import { translatePhrase } from "../../../lib/i18n";
import { jobOptionLabel } from "../../../lib/jobLabels";
import {
  emptyJobPostForm,
  jobPostFormFrom,
  jobPostFormProblems,
  jobPostPayload,
  maximumJobBenefitLength,
  maximumJobBenefits,
  maximumJobDescriptionLength,
  minimumJobDescriptionLength,
  type JobPostForm,
  type JobPostFormProblem,
} from "../../../lib/jobPostForm";
import {
  formatJobEmploymentType,
  formatJobMinimumYachtExperience,
  formatJobRequiredLanguage,
  formatJobSalaryAmountInput,
  formatJobSalaryPeriod,
  formatJobSmokerPolicy,
  formatJobVisa,
  formatJobVisibleTattooPolicy,
  formatJobYachtProgram,
  formatJobYachtType,
  jobCertificateOptions,
  jobCharacteristicOptions,
  jobEmploymentTypes,
  jobMinimumYachtExperiences,
  jobRequiredLanguages,
  jobSalaryCurrencyOptions,
  jobSalaryPeriods,
  jobSkillOptions,
  jobSmokerPolicies,
  jobVisaOptions,
  jobVisibleTattooPolicies,
  jobYachtLengthUnits,
  jobYachtPrograms,
  jobYachtTypes,
  maximumJobCharacteristicSelections,
  maximumJobSkillSelections,
  normalizeJobSalaryAmountInput,
  type EmployerJobPost,
  type JobCandidateType,
} from "../../../lib/jobPosts";
import {
  memberApi,
  memberApiMessage,
  refreshMemberData,
} from "../../../lib/memberApi";
import { useUnsavedChangesGuard } from "../../../lib/useUnsavedChangesGuard";
import { canonicalPosition } from "../../../lib/yachtOperations";
import type { YachtWorkspaceCard } from "../../../lib/yachtWorkspace";

const copy = {
  en: {
    role: "The job",
    position: "Position",
    employment: "Employment",
    location: "Where the job starts",
    startDate: "Start date",
    salary: "Salary",
    amount: "Amount",
    currency: "Currency",
    period: "per",
    select: "Select",
    yacht: "The yacht",
    fromYacht: "Fill in from my yachts",
    fromYachtHint: "The name of the yacht does not appear in the job post.",
    fromYachtNone: "I will fill it in myself",
    yachtType: "Type",
    yachtLength: "Length",
    unit: "Unit",
    program: "Use",
    moreYacht: "More about the yacht",
    brand: "Builder and model",
    brandPlaceholder: "e.g. Sirena 88",
    flag: "Flag",
    buildYear: "Year built",
    crewCount: "Crew on board",
    person: "Who you are looking for",
    experience: "Yacht experience",
    noMatter: "No preference",
    together: "Person or couple",
    languages: "Languages",
    moreCandidate: "Skills, certificates and more",
    skills: "Skills",
    characteristics: "Strengths",
    certificates: "Certificates and papers",
    visas: "Visas",
    smoker: "Smoking",
    tattoos: "Visible tattoos",
    text: "Description",
    description: "About the job",
    descriptionHint: (length: number) =>
      length < minimumJobDescriptionLength
        ? `At least ${minimumJobDescriptionLength} characters – ${length} so far.`
        : "Duties, program, cabin, leave: what a candidate wants to know.",
    benefits: "What you offer",
    benefitsHint: "One line for each, such as paid flights or a private cabin.",
    publish: "Publish job post",
    saveDraft: "Save as draft",
    save: "Save changes",
    correct: "Please complete the fields marked in red.",
    published: "Your job post is online. It stays there for one month.",
    draftSaved: "Draft saved.",
    saved: "Changes saved.",
    leaveTitle: "Leave without saving?",
    leaveText: "What you typed here will be lost.",
    leave: "Leave",
    stay: "Stay here",
    problems: {
      position: "Choose a position.",
      employmentType: "Choose the kind of employment.",
      location: "Enter a place.",
      startDate: "Choose a start date.",
      salaryAmount: "Enter the salary (1,000,000 at most).",
      yachtType: "Choose a yacht type.",
      yachtLength: "Enter the length (999 at most).",
      yachtBuildYear: "Enter a year between 1800 and 2100.",
      crewMemberCount: "Enter a number from 1 to 200.",
      description: `Write at least ${minimumJobDescriptionLength} characters.`,
      benefits: `Up to ${maximumJobBenefits} lines with at most ${maximumJobBenefitLength} characters each.`,
    },
  },
  tr: {
    role: "İş",
    position: "Pozisyon",
    employment: "Çalışma türü",
    location: "İşin başlayacağı yer",
    startDate: "Başlangıç tarihi",
    salary: "Maaş",
    amount: "Tutar",
    currency: "Para birimi",
    period: "Dönem",
    select: "Seçin",
    yacht: "Yat",
    fromYacht: "Yatlarımdan doldur",
    fromYachtHint: "Yatın adı ilanda görünmez.",
    fromYachtNone: "Kendim dolduracağım",
    yachtType: "Tür",
    yachtLength: "Uzunluk",
    unit: "Birim",
    program: "Kullanım",
    moreYacht: "Yat hakkında daha fazla bilgi",
    brand: "Marka ve model",
    brandPlaceholder: "Örn. Sirena 88",
    flag: "Bayrak",
    buildYear: "Yapım yılı",
    crewCount: "Mürettebat sayısı",
    person: "Aradığınız kişi",
    experience: "Yat deneyimi",
    noMatter: "Fark etmez",
    together: "Tek kişi veya çift",
    languages: "Diller",
    moreCandidate: "Beceri, sertifika ve diğerleri",
    skills: "Beceriler",
    characteristics: "Güçlü yönler",
    certificates: "Sertifika ve belgeler",
    visas: "Vizeler",
    smoker: "Sigara",
    tattoos: "Görünür dövme",
    text: "Açıklama",
    description: "İş hakkında",
    descriptionHint: (length: number) =>
      length < minimumJobDescriptionLength
        ? `En az ${minimumJobDescriptionLength} karakter – şu an ${length}.`
        : "Görevler, program, kamara, izin: adayın bilmek isteyeceği her şey.",
    benefits: "Sunduklarınız",
    benefitsHint:
      "Her satıra bir tane yazın; örneğin uçak bileti ya da tek kişilik kamara.",
    publish: "İlanı yayınla",
    saveDraft: "Taslak olarak kaydet",
    save: "Değişiklikleri kaydet",
    correct: "Lütfen kırmızıyla işaretli alanları tamamlayın.",
    published: "İlanınız yayında. Bir ay boyunca görünecek.",
    draftSaved: "Taslak kaydedildi.",
    saved: "Değişiklikler kaydedildi.",
    leaveTitle: "Kaydetmeden çıkılsın mı?",
    leaveText: "Burada yazdıklarınız kaybolacak.",
    leave: "Çık",
    stay: "Burada kal",
    problems: {
      position: "Bir pozisyon seçin.",
      employmentType: "Çalışma türünü seçin.",
      location: "Bir yer yazın.",
      startDate: "Başlangıç tarihini seçin.",
      salaryAmount: "Maaşı yazın (en fazla 1.000.000).",
      yachtType: "Yat türünü seçin.",
      yachtLength: "Uzunluğu yazın (en fazla 999).",
      yachtBuildYear: "1800 ile 2100 arasında bir yıl girin.",
      crewMemberCount: "1 ile 200 arasında bir sayı girin.",
      description: `En az ${minimumJobDescriptionLength} karakter yazın.`,
      benefits: `En fazla ${maximumJobBenefits} satır; her satırda en fazla ${maximumJobBenefitLength} karakter.`,
    },
  },
};

const together: Record<JobCandidateType, { en: string; tr: string }> = {
  any: { en: "No preference", tr: "Fark etmez" },
  individual: { en: "One person", tr: "Tek kişi" },
  team: { en: "Couple or team", tr: "Çift veya ekip" },
  couple: { en: "Couple", tr: "Çift" },
};

function formOf(job: EmployerJobPost | null): JobPostForm {
  return job
    ? { ...jobPostFormFrom(job), position: canonicalPosition(job.position) }
    : emptyJobPostForm;
}

const sameForm = (one: JobPostForm, other: JobPostForm) =>
  JSON.stringify(one) === JSON.stringify(other);

/** The form of a job post: a new one, a draft, or a post that is online. */
export function JobPostEditor({
  job,
  yachts = [],
}: {
  job: EmployerJobPost | null;
  /** The member's own yachts, whose details a new post can take over. */
  yachts?: YachtWorkspaceCard[];
}) {
  const router = useRouter();
  const { language } = useLanguage();
  const c = copy[language];
  const formRef = useRef<HTMLDivElement>(null);
  // The id is chosen here, so that a second attempt never makes a second post.
  const [newId] = useState(() => crypto.randomUUID());
  const [start, setStart] = useState(job);
  const [form, setForm] = useState(() => formOf(job));
  const [checked, setChecked] = useState<"draft" | "published" | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [saving, setSaving] = useState<"draft" | "published" | null>(null);
  const [failure, setFailure] = useState("");
  const [moreYacht, setMoreYacht] = useState(() =>
    Boolean(
      form.yachtBrand ||
      form.yachtFlagCountryCode ||
      form.yachtBuildYear ||
      form.crewMemberCount,
    ),
  );
  const [moreCandidate, setMoreCandidate] = useState(() =>
    Boolean(
      form.requiredSkills.length ||
      form.requiredCharacteristics.length ||
      form.requiredCertificates.length ||
      form.requiredVisas.length ||
      form.smokerPolicy !== "no_preference" ||
      form.visibleTattooPolicy !== "no_preference",
    ),
  );
  const dirty = !sameForm(form, formOf(start));

  // The page may still have shown an older state while this one was loading.
  if (job && start && job.version !== start.version && !dirty) {
    setStart(job);
    setForm(formOf(job));
  }

  useUnsavedChangesGuard(dirty && !saving, {
    title: c.leaveTitle,
    message: c.leaveText,
    confirmLabel: c.leave,
    cancelLabel: c.stay,
  });

  useEffect(() => {
    if (!attempts) return;
    formRef.current
      ?.querySelector<HTMLElement>(
        '[data-invalid="true"] :is(input, select, textarea)',
      )
      ?.focus();
  }, [attempts]);

  const problems = checked ? jobPostFormProblems(form, checked) : [];
  const problem = (field: JobPostFormProblem) =>
    problems.includes(field)
      ? c.problems[field as keyof typeof c.problems]
      : undefined;
  const set = <Key extends keyof JobPostForm>(
    field: Key,
    value: JobPostForm[Key],
  ) => setForm((current) => ({ ...current, [field]: value }));

  function fillFrom(yacht: YachtWorkspaceCard) {
    const flag = countryOptionFromNationalityValue(yacht.flag)?.code;
    setForm((current) => ({
      ...current,
      yachtType: yacht.yachtType || current.yachtType,
      yachtBrand: (yacht.model || current.yachtBrand).slice(0, 80),
      yachtFlagCountryCode: flag || current.yachtFlagCountryCode,
      crewMemberCount: yacht.crewSize
        ? String(yacht.crewSize)
        : current.crewMemberCount,
    }));
    setMoreYacht(true);
  }

  async function save(status: "draft" | "published") {
    const open = jobPostFormProblems(form, status);
    setChecked(status);
    setFailure("");
    if (open.length) {
      if (open.includes("yachtBuildYear") || open.includes("crewMemberCount")) {
        setMoreYacht(true);
      }
      setAttempts(attempts + 1);
      setFailure(c.correct);
      return;
    }

    setSaving(status);
    try {
      const values = jobPostPayload(form, status);
      const result = await memberApi<{ job: EmployerJobPost }>(
        start
          ? `/api/employer/job-posts/${start.id}`
          : "/api/employer/job-posts",
        start
          ? { method: "PATCH", body: { ...values, version: start.version } }
          : { method: "POST", body: { id: newId, ...values } },
      );
      refreshMemberData("/api/employer/job-posts");
      notify.success(
        status === "draft"
          ? c.draftSaved
          : start?.status === "published"
            ? c.saved
            : c.published,
      );
      router.push(`/hiring/jobs/${result.job.id}`);
    } catch (error) {
      setFailure(translatePhrase(memberApiMessage(error), language));
      setSaving(null);
    }
  }

  const disabled = saving !== null;
  const online = start?.status === "published";
  const choice = <T extends string>(value: T, label: string) => ({
    value,
    label,
  });

  return (
    <div ref={formRef}>
      <Stack>
        <Card title={c.role}>
          <CardBody>
            <Fields>
              <FieldPair>
                <Field label={c.position} error={problem("position")}>
                  {(control) => (
                    <PositionSelect
                      control={control}
                      value={form.position}
                      disabled={disabled}
                      onChange={(position) => set("position", position)}
                    />
                  )}
                </Field>
                <Field label={c.employment} error={problem("employmentType")}>
                  {(control) => (
                    <select
                      {...control}
                      value={form.employmentType}
                      disabled={disabled}
                      onChange={(event) =>
                        set(
                          "employmentType",
                          event.target.value as JobPostForm["employmentType"],
                        )
                      }
                    >
                      <option value="" disabled>
                        {c.select}
                      </option>
                      {jobEmploymentTypes.map((type) => (
                        <option key={type} value={type}>
                          {formatJobEmploymentType(type, language)}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label={c.location} error={problem("location")}>
                  {(control) => (
                    <LocationField
                      control={control}
                      value={form.location}
                      disabled={disabled}
                      onChange={(location) => set("location", location)}
                    />
                  )}
                </Field>
                <Field label={c.startDate} error={problem("startDate")}>
                  {(control) => (
                    <input
                      {...control}
                      type="date"
                      min={localDay()}
                      value={form.startDate}
                      disabled={disabled}
                      onChange={(event) => set("startDate", event.target.value)}
                    />
                  )}
                </Field>
              </FieldPair>
              <Field label={c.salary} error={problem("salaryAmount")}>
                {(control) => (
                  <InputGroup parts={3}>
                    <input
                      {...control}
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder={formatJobSalaryAmountInput(3500, language)}
                      value={formatJobSalaryAmountInput(
                        form.salaryAmount,
                        language,
                      )}
                      disabled={disabled}
                      onChange={(event) =>
                        set(
                          "salaryAmount",
                          normalizeJobSalaryAmountInput(event.target.value),
                        )
                      }
                    />
                    <select
                      aria-label={c.currency}
                      value={form.salaryCurrency}
                      disabled={disabled}
                      onChange={(event) =>
                        set(
                          "salaryCurrency",
                          event.target.value as JobPostForm["salaryCurrency"],
                        )
                      }
                    >
                      {jobSalaryCurrencyOptions.map((currency) => (
                        <option key={currency} value={currency}>
                          {currency}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={c.period}
                      value={form.salaryPeriod}
                      disabled={disabled}
                      onChange={(event) =>
                        set(
                          "salaryPeriod",
                          event.target.value as JobPostForm["salaryPeriod"],
                        )
                      }
                    >
                      {jobSalaryPeriods.map((period) => (
                        <option key={period} value={period}>
                          {formatJobSalaryPeriod(period, language)}
                        </option>
                      ))}
                    </select>
                  </InputGroup>
                )}
              </Field>
            </Fields>
          </CardBody>
        </Card>

        <Card title={c.yacht}>
          <CardBody>
            <Fields>
              {yachts.length ? (
                <Field label={c.fromYacht} hint={c.fromYachtHint}>
                  {(control) => (
                    <select
                      {...control}
                      defaultValue=""
                      disabled={disabled}
                      onChange={(event) => {
                        const yacht = yachts.find(
                          (own) => own.id === event.target.value,
                        );
                        if (yacht) fillFrom(yacht);
                      }}
                    >
                      <option value="">{c.fromYachtNone}</option>
                      {yachts.map((yacht) => (
                        <option key={yacht.id} value={yacht.id}>
                          {yacht.name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              ) : null}
              <FieldPair>
                <Field label={c.yachtType} error={problem("yachtType")}>
                  {(control) => (
                    <select
                      {...control}
                      value={form.yachtType}
                      disabled={disabled}
                      onChange={(event) =>
                        set(
                          "yachtType",
                          event.target.value as JobPostForm["yachtType"],
                        )
                      }
                    >
                      <option value="" disabled>
                        {c.select}
                      </option>
                      {jobYachtTypes.map((type) => (
                        <option key={type} value={type}>
                          {formatJobYachtType(type, language)}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label={c.yachtLength} error={problem("yachtLength")}>
                  {(control) => (
                    <InputGroup>
                      <input
                        {...control}
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="45"
                        maxLength={6}
                        value={form.yachtLength}
                        disabled={disabled}
                        onChange={(event) =>
                          set(
                            "yachtLength",
                            event.target.value.replace(/[^\d.,]/g, ""),
                          )
                        }
                      />
                      <select
                        aria-label={c.unit}
                        value={form.yachtLengthUnit}
                        disabled={disabled}
                        onChange={(event) =>
                          set(
                            "yachtLengthUnit",
                            event.target
                              .value as JobPostForm["yachtLengthUnit"],
                          )
                        }
                      >
                        {jobYachtLengthUnits.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </InputGroup>
                  )}
                </Field>
              </FieldPair>
              <Field label={c.program} optional>
                {(control) => (
                  <select
                    {...control}
                    value={form.yachtProgram}
                    disabled={disabled}
                    onChange={(event) =>
                      set(
                        "yachtProgram",
                        event.target.value as JobPostForm["yachtProgram"],
                      )
                    }
                  >
                    <option value="">{c.select}</option>
                    {jobYachtPrograms.map((program) => (
                      <option key={program} value={program}>
                        {formatJobYachtProgram(program, language)}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
              <MoreFields
                label={c.moreYacht}
                open={moreYacht}
                onToggle={setMoreYacht}
              >
                <FieldPair>
                  <Field label={c.brand} optional>
                    {(control) => (
                      <input
                        {...control}
                        autoComplete="off"
                        maxLength={80}
                        placeholder={c.brandPlaceholder}
                        value={form.yachtBrand}
                        disabled={disabled}
                        onChange={(event) =>
                          set("yachtBrand", event.target.value)
                        }
                      />
                    )}
                  </Field>
                  <Field label={c.flag} optional>
                    {(control) => (
                      <CountryField
                        control={control}
                        value={form.yachtFlagCountryCode}
                        disabled={disabled}
                        onChange={(code) => set("yachtFlagCountryCode", code)}
                      />
                    )}
                  </Field>
                  <Field
                    label={c.buildYear}
                    error={problem("yachtBuildYear")}
                    optional
                  >
                    {(control) => (
                      <input
                        {...control}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={4}
                        value={form.yachtBuildYear}
                        disabled={disabled}
                        onChange={(event) =>
                          set(
                            "yachtBuildYear",
                            event.target.value.replace(/\D/g, ""),
                          )
                        }
                      />
                    )}
                  </Field>
                  <Field
                    label={c.crewCount}
                    error={problem("crewMemberCount")}
                    optional
                  >
                    {(control) => (
                      <input
                        {...control}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={3}
                        value={form.crewMemberCount}
                        disabled={disabled}
                        onChange={(event) =>
                          set(
                            "crewMemberCount",
                            event.target.value.replace(/\D/g, ""),
                          )
                        }
                      />
                    )}
                  </Field>
                </FieldPair>
              </MoreFields>
            </Fields>
          </CardBody>
        </Card>

        <Card title={c.person}>
          <CardBody>
            <Fields>
              <FieldPair>
                <Field label={c.experience}>
                  {(control) => (
                    <select
                      {...control}
                      value={form.minimumYachtExperience}
                      disabled={disabled}
                      onChange={(event) =>
                        set(
                          "minimumYachtExperience",
                          event.target
                            .value as JobPostForm["minimumYachtExperience"],
                        )
                      }
                    >
                      <option value="">{c.noMatter}</option>
                      {jobMinimumYachtExperiences.map((experience) => (
                        <option key={experience} value={experience}>
                          {formatJobMinimumYachtExperience(
                            experience,
                            language,
                          )}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label={c.together}>
                  {(control) => (
                    <select
                      {...control}
                      value={form.candidateType}
                      disabled={disabled}
                      onChange={(event) =>
                        set(
                          "candidateType",
                          event.target.value as JobCandidateType,
                        )
                      }
                    >
                      {(["any", "individual", "team"] as const).map((type) => (
                        <option key={type} value={type}>
                          {together[type][language]}
                        </option>
                      ))}
                      {form.candidateType === "couple" ? (
                        <option value="couple">
                          {together.couple[language]}
                        </option>
                      ) : null}
                    </select>
                  )}
                </Field>
              </FieldPair>
              <Choices
                label={c.languages}
                options={jobRequiredLanguages.map((name) =>
                  choice(name, formatJobRequiredLanguage(name, language)),
                )}
                value={form.requiredLanguages}
                onChange={(languages) => set("requiredLanguages", languages)}
              />
              <MoreFields
                label={c.moreCandidate}
                open={moreCandidate}
                onToggle={setMoreCandidate}
              >
                <Choices
                  label={c.skills}
                  options={jobSkillOptions.map((skill) =>
                    choice(skill, jobOptionLabel(skill, language)),
                  )}
                  value={form.requiredSkills}
                  maximum={maximumJobSkillSelections}
                  onChange={(skills) => set("requiredSkills", skills)}
                />
                <Choices
                  label={c.characteristics}
                  options={jobCharacteristicOptions.map((strength) =>
                    choice(strength, jobOptionLabel(strength, language)),
                  )}
                  value={form.requiredCharacteristics}
                  maximum={maximumJobCharacteristicSelections}
                  onChange={(strengths) =>
                    set("requiredCharacteristics", strengths)
                  }
                />
                <Choices
                  label={c.certificates}
                  options={jobCertificateOptions.map((certificate) =>
                    choice(certificate, jobOptionLabel(certificate, language)),
                  )}
                  value={form.requiredCertificates}
                  onChange={(certificates) =>
                    set("requiredCertificates", certificates)
                  }
                />
                <Choices
                  label={c.visas}
                  options={jobVisaOptions.map((visa) =>
                    choice(visa, formatJobVisa(visa, language)),
                  )}
                  value={form.requiredVisas}
                  onChange={(visas) => set("requiredVisas", visas)}
                />
                <FieldPair>
                  <Field label={c.smoker}>
                    {(control) => (
                      <select
                        {...control}
                        value={form.smokerPolicy}
                        disabled={disabled}
                        onChange={(event) =>
                          set(
                            "smokerPolicy",
                            event.target.value as JobPostForm["smokerPolicy"],
                          )
                        }
                      >
                        {jobSmokerPolicies.map((policy) => (
                          <option key={policy} value={policy}>
                            {policy === "no_preference"
                              ? c.noMatter
                              : formatJobSmokerPolicy(policy, language)}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                  <Field label={c.tattoos}>
                    {(control) => (
                      <select
                        {...control}
                        value={form.visibleTattooPolicy}
                        disabled={disabled}
                        onChange={(event) =>
                          set(
                            "visibleTattooPolicy",
                            event.target
                              .value as JobPostForm["visibleTattooPolicy"],
                          )
                        }
                      >
                        {jobVisibleTattooPolicies.map((policy) => (
                          <option key={policy} value={policy}>
                            {policy === "no_preference"
                              ? c.noMatter
                              : formatJobVisibleTattooPolicy(policy, language)}
                          </option>
                        ))}
                      </select>
                    )}
                  </Field>
                </FieldPair>
              </MoreFields>
            </Fields>
          </CardBody>
        </Card>

        <Card title={c.text}>
          <CardBody>
            <Fields>
              <Field
                label={c.description}
                hint={c.descriptionHint(form.description.trim().length)}
                error={problem("description")}
              >
                {(control) => (
                  <textarea
                    {...control}
                    rows={8}
                    maxLength={maximumJobDescriptionLength}
                    value={form.description}
                    disabled={disabled}
                    onChange={(event) => set("description", event.target.value)}
                  />
                )}
              </Field>
              <Field
                label={c.benefits}
                hint={c.benefitsHint}
                error={problem("benefits")}
                optional
              >
                {(control) => (
                  <textarea
                    {...control}
                    rows={4}
                    maxLength={maximumJobDescriptionLength}
                    value={form.benefits}
                    disabled={disabled}
                    onChange={(event) => set("benefits", event.target.value)}
                  />
                )}
              </Field>
            </Fields>
          </CardBody>
        </Card>

        <FormError message={failure} />
        <FormActions>
          {online ? null : (
            <Button
              icon={Save}
              pending={saving === "draft"}
              disabled={disabled}
              onClick={() => void save("draft")}
            >
              {c.saveDraft}
            </Button>
          )}
          <Button
            tone="primary"
            icon={online ? Save : Send}
            pending={saving === "published"}
            disabled={disabled}
            onClick={() => void save("published")}
          >
            {online ? c.save : c.publish}
          </Button>
        </FormActions>
      </Stack>
    </div>
  );
}
