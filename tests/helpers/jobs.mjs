/** People and records the tests about jobs share. */
export const captain = "10000000-0000-4000-8000-000000000001";
export const stranger = "10000000-0000-4000-8000-000000000002";
export const crew = "10000000-0000-4000-8000-000000000003";
export const jobId = "50000000-0000-4000-8000-000000000001";
export const applicationId = "60000000-0000-4000-8000-000000000001";

const day = 86_400_000;
export const daysFromNow = (days) =>
  new Date(Date.now() + days * day).toISOString();

/** A published job post the way the database stores it. */
export function jobRow(change = {}) {
  return {
    id: jobId,
    created_by: captain,
    listing_number: "25084",
    title: "Stewardess",
    position: "Stewardess",
    department: "Interior",
    employment_type: "permanent",
    candidate_type: "any",
    location: "Göcek, Türkiye",
    start_date: "2031-05-01",
    summary: "",
    description:
      "Join a friendly crew for the summer season in the Aegean. Interior service and laundry.",
    responsibilities: [],
    requirements: [],
    benefits: ["Flights home"],
    salary_min: 3500,
    salary_max: 3500,
    salary_currency: "EUR",
    salary_period: "month",
    salary_visible: true,
    smoker_policy: "no_preference",
    visible_tattoo_policy: "no_preference",
    required_languages: ["English"],
    required_skills: [],
    required_characteristics: [],
    required_certificates: [],
    required_visas: [],
    yacht_brand: "Benetti",
    yacht_flag_country_code: "MT",
    yacht_build_year: 2019,
    yacht_type: "motor_yacht",
    yacht_program: "private",
    yacht_length: 40,
    yacht_length_unit: "m",
    crew_member_count: 7,
    minimum_yacht_experience: "1_year",
    status: "published",
    version: 3,
    published_at: daysFromNow(-10),
    closes_at: daysFromNow(20),
    closed_at: null,
    closure_reason: null,
    created_at: daysFromNow(-12),
    updated_at: daysFromNow(-1),
    ...change,
  };
}

/** What the form sends for a complete job post. */
export function jobForm(change = {}) {
  return {
    position: "Stewardess",
    employmentType: "permanent",
    candidateType: "any",
    smokerPolicy: "no_preference",
    visibleTattooPolicy: "no_preference",
    requiredLanguages: ["English"],
    requiredSkills: [],
    requiredCharacteristics: [],
    requiredCertificates: [],
    requiredVisas: [],
    yachtBrand: "Benetti",
    yachtFlagCountryCode: "MT",
    yachtBuildYear: 2019,
    yachtType: "motor_yacht",
    yachtProgram: "private",
    yachtLength: 40,
    yachtLengthUnit: "m",
    crewMemberCount: 7,
    minimumYachtExperience: "1_year",
    location: "Göcek, Türkiye",
    startDate: "2031-05-01",
    summary: "",
    description:
      "Join a friendly crew for the summer season in the Aegean. Interior service and laundry.",
    responsibilities: [],
    requirements: [],
    benefits: ["Flights home"],
    salaryMin: 3500,
    salaryMax: 3500,
    salaryCurrency: "EUR",
    salaryPeriod: "month",
    status: "published",
    ...change,
  };
}

/** An application of one person the way the database stores it. */
export function applicationRow(change = {}) {
  return {
    id: applicationId,
    job_post_id: jobId,
    applicant_user_id: crew,
    crew_profile_id: "40000000-0000-4000-8000-000000000001",
    applicant_role: "crew",
    applicant_name_snapshot: "Mert Işık",
    applicant_position_snapshot: "Stewardess",
    application_mode: "individual",
    cover_note: "I can start in May.",
    status: "submitted",
    version: 1,
    submitted_at: daysFromNow(-2),
    updated_at: daysFromNow(-2),
    created_at: daysFromNow(-2),
    withdrawn_at: null,
    status_changed_at: daysFromNow(-2),
    ...change,
  };
}

/** The person of that application, with the profile they sent along. */
export function memberRow(change = {}) {
  return {
    id: "70000000-0000-4000-8000-000000000001",
    application_id: applicationId,
    job_post_id: jobId,
    member_user_id: crew,
    crew_profile_id: "40000000-0000-4000-8000-000000000001",
    member_role: "crew",
    is_primary: true,
    member_name_snapshot: "Mert Işık",
    member_position_snapshot: "Stewardess",
    member_public_crew_id_snapshot: "3A77719F",
    candidate_snapshot: { profile: { bio: "" }, experience_years: 2 },
    media_snapshot: { gallery: [], avatar_source: "" },
    captured_at: daysFromNow(-2),
    expires_at: daysFromNow(170),
    purged_at: null,
    created_at: daysFromNow(-2),
    ...change,
  };
}

/** An employer account that may post jobs. */
export function postingAccount(userId = captain, change = {}) {
  return {
    user_id: userId,
    account_role: "captain",
    posting_status: "enabled",
    ...change,
  };
}
