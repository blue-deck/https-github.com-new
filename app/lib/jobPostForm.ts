import {
  formatJobSalaryAmountInput,
  isJobSalaryCurrencyOption,
  parseJobSalaryAmountInput,
  type EmployerJobPost,
  type JobCandidateType,
  type JobCertificate,
  type JobCharacteristic,
  type JobEmploymentType,
  type JobMinimumYachtExperience,
  type JobRequiredLanguage,
  type JobSalaryCurrencyOption,
  type JobSalaryPeriod,
  type JobSkill,
  type JobSmokerPolicy,
  type JobVisa,
  type JobVisibleTattooPolicy,
  type JobYachtLengthUnit,
  type JobYachtProgram,
  type JobYachtType,
} from "./jobPosts";

export const minimumJobDescriptionLength = 60;
export const maximumJobDescriptionLength = 8_000;
export const maximumJobBenefits = 20;
export const maximumJobBenefitLength = 320;

/** What the job post form holds while somebody fills it in. */
export type JobPostForm = {
  position: string;
  employmentType: JobEmploymentType | "";
  location: string;
  startDate: string;
  salaryAmount: string;
  salaryCurrency: JobSalaryCurrencyOption;
  salaryPeriod: JobSalaryPeriod;
  yachtType: JobYachtType | "";
  yachtLength: string;
  yachtLengthUnit: JobYachtLengthUnit;
  yachtProgram: JobYachtProgram | "";
  yachtBrand: string;
  yachtFlagCountryCode: string;
  yachtBuildYear: string;
  crewMemberCount: string;
  candidateType: JobCandidateType;
  minimumYachtExperience: JobMinimumYachtExperience | "";
  smokerPolicy: JobSmokerPolicy;
  visibleTattooPolicy: JobVisibleTattooPolicy;
  requiredLanguages: JobRequiredLanguage[];
  requiredSkills: JobSkill[];
  requiredCharacteristics: JobCharacteristic[];
  requiredCertificates: JobCertificate[];
  requiredVisas: JobVisa[];
  description: string;
  benefits: string;
};

/** Fields with something to correct, in the order of the form. */
export type JobPostFormProblem = keyof JobPostForm;

export const emptyJobPostForm: JobPostForm = {
  position: "",
  employmentType: "",
  location: "",
  startDate: "",
  salaryAmount: "",
  salaryCurrency: "EUR",
  salaryPeriod: "month",
  yachtType: "",
  yachtLength: "",
  yachtLengthUnit: "m",
  yachtProgram: "",
  yachtBrand: "",
  yachtFlagCountryCode: "",
  yachtBuildYear: "",
  crewMemberCount: "",
  candidateType: "any",
  minimumYachtExperience: "",
  smokerPolicy: "no_preference",
  visibleTattooPolicy: "no_preference",
  requiredLanguages: [],
  requiredSkills: [],
  requiredCharacteristics: [],
  requiredCertificates: [],
  requiredVisas: [],
  description: "",
  benefits: "",
};

export function jobPostFormFrom(job: EmployerJobPost): JobPostForm {
  const amount = job.salary?.min ?? job.salary?.max;
  const currency = job.salary?.currency;
  return {
    position: job.position,
    employmentType: job.employmentType,
    location: job.location,
    startDate: job.startDate || "",
    salaryAmount: amount ? formatJobSalaryAmountInput(amount) : "",
    salaryCurrency: isJobSalaryCurrencyOption(currency) ? currency : "EUR",
    salaryPeriod: job.salary?.period || "month",
    yachtType: job.yachtType || "",
    yachtLength: job.yachtLength === null ? "" : String(job.yachtLength),
    yachtLengthUnit: job.yachtLengthUnit || "m",
    yachtProgram: job.yachtProgram || "",
    yachtBrand: job.yachtBrand || "",
    yachtFlagCountryCode: job.yachtFlagCountryCode || "",
    yachtBuildYear: numberText(job.yachtBuildYear),
    crewMemberCount: numberText(job.crewMemberCount),
    candidateType: job.candidateType,
    minimumYachtExperience: job.minimumYachtExperience || "",
    smokerPolicy: job.smokerPolicy,
    visibleTattooPolicy: job.visibleTattooPolicy,
    requiredLanguages: job.requiredLanguages,
    requiredSkills: job.requiredSkills,
    requiredCharacteristics: job.requiredCharacteristics,
    requiredCertificates: job.requiredCertificates,
    requiredVisas: job.requiredVisas,
    description: job.description,
    benefits: job.benefits.join("\n"),
  };
}

/**
 * What still has to be corrected. A draft needs a position, the kind of
 * employment and a place; a post that goes online needs the rest as well.
 */
export function jobPostFormProblems(
  form: JobPostForm,
  status: "draft" | "published",
): JobPostFormProblem[] {
  const online = status === "published";
  const salary = parseJobSalaryAmountInput(form.salaryAmount);
  const length = yachtLengthOf(form);
  const checks: Array<[JobPostFormProblem, boolean]> = [
    ["position", Boolean(form.position)],
    ["employmentType", Boolean(form.employmentType)],
    ["location", form.location.trim().length >= (online ? 2 : 1)],
    ["startDate", !online || Boolean(form.startDate)],
    [
      "salaryAmount",
      form.salaryAmount.trim() ? salary !== null && salary > 0 : !online,
    ],
    ["yachtType", !online || Boolean(form.yachtType)],
    ["yachtLength", form.yachtLength.trim() ? length !== null : !online],
    ["yachtBuildYear", isWholeNumber(form.yachtBuildYear, 1800, 2100)],
    ["crewMemberCount", isWholeNumber(form.crewMemberCount, 1, 200)],
    [
      "description",
      !online || form.description.trim().length >= minimumJobDescriptionLength,
    ],
    [
      "benefits",
      benefitsOf(form).length <= maximumJobBenefits &&
        benefitsOf(form).every(
          (line) => line.length <= maximumJobBenefitLength,
        ),
    ],
  ];
  return checks.filter(([, correct]) => !correct).map(([field]) => field);
}

/** The request for a form without problems. */
export function jobPostPayload(
  form: JobPostForm,
  status: "draft" | "published",
) {
  const salary = parseJobSalaryAmountInput(form.salaryAmount);
  const yachtLength = yachtLengthOf(form);
  return {
    position: form.position,
    employmentType: form.employmentType,
    candidateType: form.candidateType,
    smokerPolicy: form.smokerPolicy,
    visibleTattooPolicy: form.visibleTattooPolicy,
    requiredLanguages: form.requiredLanguages,
    requiredSkills: form.requiredSkills,
    requiredCharacteristics: form.requiredCharacteristics,
    requiredCertificates: form.requiredCertificates,
    requiredVisas: form.requiredVisas,
    yachtBrand: form.yachtBrand.trim() || null,
    yachtFlagCountryCode: form.yachtFlagCountryCode || null,
    yachtBuildYear: numberOf(form.yachtBuildYear),
    yachtType: form.yachtType || null,
    yachtProgram: form.yachtProgram || null,
    yachtLength,
    yachtLengthUnit: yachtLength === null ? null : form.yachtLengthUnit,
    crewMemberCount: numberOf(form.crewMemberCount),
    minimumYachtExperience: form.minimumYachtExperience || null,
    location: form.location.trim(),
    startDate: form.startDate || null,
    summary: "",
    description: form.description.trim(),
    responsibilities: [],
    requirements: [],
    benefits: benefitsOf(form),
    salaryMin: salary,
    salaryMax: salary,
    salaryCurrency: form.salaryCurrency,
    salaryPeriod: form.salaryPeriod,
    status,
  };
}

function yachtLengthOf(form: JobPostForm) {
  if (!form.yachtLength.trim()) return null;
  const length =
    Math.round(Number(form.yachtLength.trim().replace(",", ".")) * 100) / 100;
  return length > 0 && length <= 999 ? length : null;
}

function benefitsOf(form: JobPostForm) {
  return form.benefits
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function numberOf(value: string) {
  return value.trim() ? Number(value) : null;
}

function numberText(value: number | null) {
  return value === null ? "" : String(value);
}

/** Empty is fine: these fields are optional. */
function isWholeNumber(value: string, minimum: number, maximum: number) {
  if (!value.trim()) return true;
  const number = Number(value);
  return Number.isInteger(number) && number >= minimum && number <= maximum;
}
