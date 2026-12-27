/** Papers and certificates of a crew member. */

export type CrewCertificate = {
  id?: string;
  document_type: string;
  category: string;
  issuer: string;
  issue_date: string;
  expiry_date: string;
  no_expiry: boolean;
  show_on_cv: boolean;
  /** A temporary link to the stored file, only for its owner. */
  file_url: string;
  has_file?: boolean;
  notes: string;
};

/** What fits on the CV. */
export const maximumCvCertificates = 15;

export const certificateCatalog: ReadonlyArray<{
  category: string;
  items: readonly string[];
}> = [
  {
    category: "Identity & Travel",
    items: [
      "Passport",
      "National ID",
      "Seaman's Book",
      "Seafarer Discharge Book",
      "Discharge Certificate",
      "Certificate of Equivalent Competency",
      "Schengen Visa",
      "US B1/B2 Visa",
      "UK Visa",
      "Australian Maritime Crew Visa",
      "Australian Maritime Crew Visa 988",
      "Residence Permit",
      "Work Permit",
      "Vaccination Record",
      "Yellow Fever Certificate",
    ],
  },
  {
    category: "STCW & Safety",
    items: [
      "STCW Basic Safety Training",
      "STCW Elementary First Aid",
      "STCW Personal Survival Techniques",
      "STCW Fire Prevention and Fire Fighting",
      "STCW Personal Safety and Social Responsibility",
      "STCW Security Awareness",
      "Designated Security Duties",
      "Proficiency in Survival Craft",
      "Advanced Fire Fighting",
      "Medical First Aid",
      "Medical Care On Board",
      "PDSD",
      "Crowd Management",
      "Crisis Management",
      "Passenger Ship Safety",
      "Ship Security Officer",
      "Helicopter Underwater Escape Training",
      "MCA Security Awareness",
      "MCA Designated Security Duties",
    ],
  },
  {
    category: "Deck & Captain",
    items: [
      "Certificate of Competency",
      "MCA Master 200GT",
      "MCA Master 500GT",
      "MCA Master 3000GT",
      "MCA OOW Yachts",
      "MCA Chief Mate Yachts",
      "RYA Day Skipper",
      "RYA Coastal Skipper",
      "RYA Yachtmaster Coastal",
      "RYA Yachtmaster Offshore",
      "RYA Yachtmaster Ocean",
      "RYA/MCA Yachtmaster Coastal Commercial Endorsement",
      "RYA/MCA Yachtmaster Offshore Commercial Endorsement",
      "RYA/MCA Yachtmaster Ocean Commercial Endorsement",
      "IYT International Bareboat Skipper",
      "IYT Master of Yachts Coastal",
      "IYT Master of Yachts Limited",
      "IYT Master of Yachts Unlimited",
      "IYT Superyacht Deck Crew",
      "AMSA Master <24m",
      "AMSA Master <35m",
      "AMSA Master <45m",
      "AMSA Mate <80m",
      "Master 200GT",
      "Master 500GT",
      "Master 3000GT",
      "OOW",
      "OOW Yachts",
      "Chief Mate Yachts",
      "GMDSS GOC",
      "GMDSS ROC",
      "Radar / ARPA",
      "ECDIS",
      "Electronic Navigation Systems",
      "Efficient Deckhand",
      "Bridge Resource Management",
      "MCA HELM Operational",
      "MCA HELM Management",
      "Celestial Navigation",
      "Ocean Passage Making",
      "Boatmaster Licence",
    ],
  },
  {
    category: "Powerboat, RIB & PWC",
    items: [
      "RYA Powerboat Level 2",
      "RYA Intermediate Powerboat",
      "RYA Advanced Powerboat",
      "RYA Tender Operator",
      "RYA Personal Watercraft",
      "RYA PWC Proficiency",
      "RYA PWC Instructor",
      "IYT Small Powerboat & RIB Master",
      "IYT Rib Master",
      "IYT Tender Operator",
      "IYT Personal Watercraft Operator",
      "Jet Ski Licence",
      "PWC / Jet Ski Instructor",
      "VHF Short Range Certificate",
    ],
  },
  {
    category: "Engineering",
    items: [
      "AEC 1",
      "AEC 2",
      "Approved Engine Course",
      "MEOL",
      "MCA Marine Engine Operator Licence",
      "Small Vessel Second Engineer",
      "Small Vessel Chief Engineer",
      "MCA SV Second Engineer",
      "MCA SV Chief Engineer",
      "AMSA Marine Engine Driver Grade 3",
      "AMSA Marine Engine Driver Grade 2",
      "AMSA Marine Engine Driver Grade 1",
      "AMSA Engineer Class 3",
      "Y4 Engineer",
      "Y3 Engineer",
      "Y2 Engineer",
      "Y1 Engineer",
      "High Voltage Operational",
      "High Voltage Management",
      "Refrigeration",
      "Hydraulics",
      "Watermaker Training",
      "Engine Manufacturer Training",
    ],
  },
  {
    category: "Interior & Galley",
    items: [
      "Food Hygiene Level 2",
      "Food Hygiene Level 3",
      "Food Safety Level 2",
      "Food Safety Level 3",
      "HACCP",
      "Allergen Awareness",
      "Ship's Cook Certificate",
      "Chef Diploma",
      "Culinary Arts Certificate",
      "Galley Management",
      "Wine Service",
      "WSET Level 1",
      "WSET Level 2",
      "Silver Service",
      "Barista",
      "Mixology",
      "Housekeeping",
      "Laundry",
      "Floristry",
      "Spa / Massage Certificate",
    ],
  },
  {
    category: "Medical",
    items: [
      "ENG1 Medical",
      "ML5 Medical",
      "Medical Fitness Certificate",
      "Seafarer Medical Certificate",
      "COVID Vaccination",
    ],
  },
  {
    category: "Driving",
    items: [
      "Driving License",
      "International Driving Permit",
      "Commercial Driver Licence",
    ],
  },
  {
    category: "Diving",
    items: [
      "Diving Certificate",
      "PADI Open Water",
      "PADI Advanced Open Water",
      "PADI Rescue Diver",
      "PADI Divemaster",
      "PADI Instructor",
      "SSI Open Water",
      "SSI Advanced Adventurer",
      "SSI Diving Certificate",
    ],
  },
];

/** The group a paper belongs to; "" for one with its own name. */
export function certificateCategory(type: string) {
  const name = type.trim();
  return name
    ? certificateCatalog.find((group) => group.items.includes(name))
        ?.category || ""
    : "";
}

type ListedPaper = {
  document_type?: string | null;
  category?: string | null;
  expiry_date?: string | null;
  no_expiry?: boolean | null;
};

/** The papers that go on the CV, in its order. */
export function cvCertificates<T extends ListedPaper>(
  certificates: readonly T[],
) {
  return sortCertificates(certificates).slice(0, maximumCvCertificates);
}

/** Passport, visa, seaman's book and licences first, then what expires first. */
export function sortCertificates<T extends ListedPaper>(
  certificates: readonly T[],
) {
  return [...certificates].sort(
    (first, second) =>
      importance(first) - importance(second) ||
      expiryTime(first) - expiryTime(second) ||
      (first.document_type || "").localeCompare(
        second.document_type || "",
        "en",
        { sensitivity: "base" },
      ),
  );
}

function importance(certificate: ListedPaper) {
  const type = plain(certificate.document_type);
  const category = plain(
    certificate.category ||
      certificateCategory(certificate.document_type || ""),
  );
  const both = `${type} ${category}`;
  if (/\bpassport\b/.test(both)) return 0;
  if (/\bschengen\b/.test(both)) return 1;
  if (/\b(seaman|seafarer|discharge)\b/.test(both)) return 2;
  if (
    category.includes("deck & captain") ||
    /\b(master|captain|chief mate|oow|coc|certificate of competency|yachtmaster|helm|gmdss)\b|\d+\s*gt\b|\bgt\b/.test(
      both,
    )
  ) {
    return 3;
  }
  return 10;
}

function expiryTime(certificate: ListedPaper) {
  if (certificate.no_expiry || !certificate.expiry_date) {
    return Number.MAX_SAFE_INTEGER;
  }
  const time = Date.parse(certificate.expiry_date);
  return Number.isFinite(time) ? time : Number.MAX_SAFE_INTEGER - 1;
}

function plain(value: string | null | undefined) {
  return (value || "")
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
