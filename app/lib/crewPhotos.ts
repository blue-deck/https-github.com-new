/** A photo of a crew member, as its owner sees it. */
export type CrewPhoto = {
  id: string;
  /** A private link that works for about a day. */
  url: string;
  /** Chosen for the CV; the others only their owner sees. */
  onCv: boolean;
};

export type CrewPhotos = {
  /** The folder of this member; new photos are stored below it. */
  profileId: string;
  crewId: string;
  photos: CrewPhoto[];
};

/** "first" also brings a photo onto the CV. */
export const crewPhotoChanges = ["show", "hide", "first"] as const;
export type CrewPhotoChange = (typeof crewPhotoChanges)[number];

/** As many photos fit on the CV. */
export const cvPhotoLimit = 4;
