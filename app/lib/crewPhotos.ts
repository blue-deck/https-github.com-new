/** A photo of a crew member, as its owner sees it. */
export type CrewPhoto = {
  id: string;
  /** A private address that works for an hour; empty if the file is lost. */
  url: string;
  /** On the profile everybody can see, otherwise only in the CV gallery. */
  onProfile: boolean;
};

export type CrewPhotos = {
  /** The folder of this member; new photos are stored below it. */
  profileId: string;
  crewId: string;
  photos: CrewPhoto[];
};

/** "first" also brings a photo onto the profile. */
export const crewPhotoChanges = ["show", "hide", "first"] as const;
export type CrewPhotoChange = (typeof crewPhotoChanges)[number];

/** As many photos fit on the public profile. */
export const profilePhotoLimit = 4;
