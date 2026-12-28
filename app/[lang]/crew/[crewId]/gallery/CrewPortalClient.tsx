"use client";

import Link from "next/link";
import { Camera, FileText, UserRound } from "lucide-react";
import { BlueDeckMark } from "../../../../components/BlueDeckLogo";
import { CrewBackLink } from "../../../../components/CrewBackLink";
import {
  primaryPosition,
  text,
  type CrewPortalGalleryData,
} from "../../../../lib/crewCvFormat";
import { CrewCvStatus, useCrewCv, usePrivateCrewMedia } from "../../useCrewCvAccess";
import { PublicCrewGallery } from "./GalleryClient";

export function CrewPortalClient({ crewId }: { crewId: string }) {
  const state = useCrewCv<CrewPortalGalleryData>(crewId, "gallery");
  const ready = state.kind === "ready" ? state : null;
  const mediaSource = usePrivateCrewMedia(
    ready
      ? [
          text(ready.data.profile, "profile_photo_url"),
          ...ready.data.photos.map((photo) => photo.imageUrl),
        ]
      : [],
    ready ? ready.authorization : "",
  );

  if (!ready) return <CrewCvStatus state={state} />;

  const gallery = ready.data;
  const name = text(gallery.profile, "full_name") || "Crew Member";
  const position = primaryPosition(gallery.profile);
  const profilePhoto = mediaSource(text(gallery.profile, "profile_photo_url"));
  const publicCrewId = text(gallery.profile, "public_crew_id") || crewId;
  const photos = gallery.photos.map((photo) => ({
    id: photo.id,
    imageUrl: mediaSource(photo.imageUrl),
  }));

  return (
    <main className="bd-page-gutter min-h-screen min-w-0 bg-[#eef5f6] px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))] text-[#06111f] sm:px-6 sm:pb-6 lg:px-8">
      <nav aria-label="Crew portal navigation" className="bd-page-frame mx-auto mb-3 flex max-w-6xl items-center justify-between gap-3">
        <CrewBackLink href={`/find-crew/${encodeURIComponent(publicCrewId)}`} />
        <Link href="/" aria-label="BlueDeck home" className="bd-focus inline-flex min-h-11 items-center gap-2 rounded-lg px-1">
          <BlueDeckMark className="h-9 w-9" />
          <span className="text-xs font-black tracking-wide text-[#173f4a]">BlueDeck.app</span>
        </Link>
      </nav>
      <section className="bd-page-frame mx-auto max-w-6xl overflow-hidden rounded-2xl border border-[#c7d9df] bg-white shadow-xl shadow-slate-950/5 sm:rounded-[28px]">
        <header className="relative overflow-hidden bg-[#06111f] px-4 py-6 text-white sm:px-8 sm:py-7">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_16%_20%,rgba(95,211,229,0.22),transparent_30%),linear-gradient(120deg,#06111f_0%,#0d2534_56%,#123748_100%)]" />
          <div className="relative flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-[3px] border-white bg-[#dce8ec] shadow-xl shadow-slate-950/25 sm:h-32 sm:w-32 sm:rounded-[20px]">
                {profilePhoto ? (
                  <img
                    src={profilePhoto}
                    alt={`${name} profile photo`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[#2d7482]">
                    <UserRound className="h-12 w-12 sm:h-16 sm:w-16" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9be7f1]">Crew portal</p>
                <h1 className="mt-1 break-words text-2xl font-black leading-tight sm:text-4xl" data-i18n-ignore>{name}</h1>
                <p className="mt-2 break-words text-sm font-semibold text-white/80">{position}</p>
              </div>
            </div>
            <Link
              href={`/crew/${encodeURIComponent(publicCrewId)}`}
              className="bd-focus inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-[#173f4a] transition hover:bg-cyan-50 sm:w-auto"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              Open CV
            </Link>
          </div>
        </header>

        <section className="min-w-0 p-4 sm:p-6 lg:p-7">
          <div className="mb-5 flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#173f4a] text-white shadow-lg shadow-[#173f4a]/15">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-black text-[#06111f]">Photo Gallery</h2>
              <p className="text-sm font-semibold text-[#64727a]">Tap a photo to view it larger.</p>
            </div>
          </div>
          <PublicCrewGallery photos={photos} crewName={name} />
        </section>
      </section>
    </main>
  );
}
