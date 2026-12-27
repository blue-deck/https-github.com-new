import type { DiscoverableCrewPreview } from "./findCrewData";
import type { JobApplicationJobAvailability } from "./jobApplications";
import type { PublicJobCard } from "./jobPosts";

export type SavedJob = {
  job: PublicJobCard;
  availability: JobApplicationJobAvailability;
};

export type SavedJobList = { jobs: SavedJob[] };

export type SavedCrewList = {
  crew: DiscoverableCrewPreview[];
  /** Saved people who left the directory for the moment. */
  hidden: number;
};
