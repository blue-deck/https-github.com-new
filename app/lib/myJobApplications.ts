import type {
  JobApplicationJobAvailability,
  OwnJobApplication,
} from "./jobApplications";
import type {
  JobEmploymentType,
  JobPostStatus,
} from "./jobPosts";
import type { MarketplaceAccountRole } from "./marketplaceCapabilities";

export type MyJobApplicationJob = {
  id: string;
  listingNumber: string;
  title: string;
  position: string;
  department: string;
  employmentType: JobEmploymentType;
  location: string;
  startDate: string | null;
  status: JobPostStatus;
  jobAvailability: JobApplicationJobAvailability;
};

export type MyJobApplication = OwnJobApplication & {
  /** False for the partner in a joint application of two people. */
  isOwn: boolean;
  job: MyJobApplicationJob;
};

export type MyJobApplicationsResponse = {
  ok: true;
  role: MarketplaceAccountRole;
  eligible: boolean;
  applications: MyJobApplication[];
};
