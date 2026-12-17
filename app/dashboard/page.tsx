"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AlertCircle,
  ArrowRight,
  BriefcaseBusiness,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Inbox,
  NotebookPen,
  LoaderCircle,
  Plus,
  RefreshCw,
  ShieldCheck,
  Ship,
  ShipWheel,
  Trash2,
  UserPlus,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useLanguage } from "../components/LanguageProvider";
import { isExpiredAuthSession } from "../lib/authSessionErrors";
import {
  dashboardPhotoFromMetadata,
  removeDashboardPhoto as clearDashboardPhoto,
  saveDashboardPhoto as persistDashboardPhoto,
  subscribeDashboardPhotoUpdates,
} from "../lib/accountIdentity";
import {
  loadAccountCapabilities,
  type AccountCapabilities,
} from "../lib/accountCapabilities";
import {
  normalizeCrewPortfolioStoragePath,
  signCrewPortfolioReferences,
} from "../lib/crewPortfolioStorage";
import { supabase } from "../lib/supabase";
import {
  pendingEmployerRequestsLabel,
  usePendingEmployerRequests,
} from "../lib/usePendingEmployerRequests";
import { resolveSupabaseUrl } from "../lib/supabaseConfig";
import TeamCouplePanel from "./TeamCouplePanel";
import styles from "./dashboard.module.css";

type DashboardProfile = {
  id?: string;
  crew_profile_id?: string;
  email?: string;
  full_name?: string;
  phone?: string;
  role?: string;
  is_admin?: boolean;
  profile_photo_url?: string;
  dashboard_photo_url?: string;
};

type DashboardYachtInvite = {
  id: string;
  yacht_id: string;
  yacht_name: string;
  position?: string;
  department?: string;
  public_crew_id?: string;
  invited_email?: string;
  created_at?: string;
  crew_profile_id?: string;
  sender_name?: string;
  sender_role?: string;
  token?: string;
};

type DashboardDeck = {
  id: string;
  yacht_id: string;
  yacht_name: string;
  position?: string;
  department?: string;
};

const dashboardCopy = {
  en: {
    profileDescription: "Crew ID, documents and CV.",
    galleryDescription: "Your professional photo gallery.",
    inviteBadge: "Invite",
    inviteTitle: "Yacht Invite",
    invitedBy: "You are invited by",
    invitedFor: "for",
    crewDuty: "crew duty",
    sent: "Sent",
    from: "From",
    blueDeckCaptain: "BlueDeck captain",
    blueDeckYacht: "BlueDeck yacht",
    acceptingInvite: "Accepting...",
    acceptInvite: "Accept Yacht Invite",
    additionalDecks: (count: number) => `+${count} additional ${count === 1 ? "deck" : "decks"}`,
    captainWorkspaceDescription: "Yachts, crew and onboard operations.",
    openWorkspace: "Open workspace",
    hiringDescription: "Job posts, applicants and hiring.",
    applicationsTitle: "My Applications",
    applicationsDescription: "Track your applications and their status.",
    contractsDescription: "Your assigned yacht contracts.",
    photoUpdateFailed: "Your photo could not be updated.",
    photoStorageUnavailable: "Photo storage is not ready yet. Please try again later.",
    photoRemoveFailed: "Your photo could not be removed.",
    photoInvalidFile: "Please choose a JPG, PNG, WebP or AVIF photo smaller than 10 MB.",
    loadFailedTitle: "Your dashboard could not be loaded",
    loadFailedDescription: "We could not load your account access. Please try again to open your workspace.",
    tryAgain: "Try again",
    inviteLinkIncomplete: "This invitation link is incomplete. Ask the sender to create a new invitation.",
    inviteAcceptFailed: "Invitation could not be accepted.",
  },
  tr: {
    profileDescription: "Mürettebat kimliğiniz, belgeleriniz ve CV’niz.",
    galleryDescription: "Profesyonel fotoğraf galeriniz.",
    inviteBadge: "Davet",
    inviteTitle: "Yat Daveti",
    invitedBy: "Şu yat tarafından davet edildiniz:",
    invitedFor: "Görev",
    crewDuty: "mürettebat görevi",
    sent: "Gönderildi",
    from: "Gönderen",
    blueDeckCaptain: "BlueDeck kaptanı",
    blueDeckYacht: "BlueDeck yatı",
    acceptingInvite: "Kabul ediliyor...",
    acceptInvite: "Yat Davetini Kabul Et",
    additionalDecks: (count: number) => `+${count} ek tekne`,
    captainWorkspaceDescription: "Yatlar, mürettebat ve tekne operasyonları.",
    openWorkspace: "Çalışma alanını aç",
    hiringDescription: "İş ilanları, adaylar ve işe alım.",
    applicationsTitle: "Başvurularım",
    applicationsDescription: "Başvurularınızı ve güncel durumlarını takip edin.",
    contractsDescription: "Profilinize atanmış yat kontratları.",
    photoUpdateFailed: "Fotoğrafınız güncellenemedi.",
    photoStorageUnavailable: "Fotoğraf depolama alanı henüz hazır değil. Lütfen daha sonra tekrar deneyin.",
    photoRemoveFailed: "Fotoğrafınız kaldırılamadı.",
    photoInvalidFile: "Lütfen 10 MB'den küçük bir JPG, PNG, WebP veya AVIF fotoğraf seçin.",
    loadFailedTitle: "Dashboard yüklenemedi",
    loadFailedDescription: "Hesap erişiminizi yükleyemedik. Çalışma alanınızı açmak için lütfen tekrar deneyin.",
    tryAgain: "Tekrar dene",
    inviteLinkIncomplete: "Bu davet bağlantısı eksik. Gönderenden yeni bir davet oluşturmasını isteyin.",
    inviteAcceptFailed: "Davet kabul edilemedi.",
  },
} as const;

function cleanDisplayName(profile?: DashboardProfile | null) {
  const name = profile?.full_name?.trim();
  if (name && name !== profile?.email) return name;
  return "";
}

function uniqueById<T extends { id?: string }>(items: T[]) {
  return items.filter(
    (item, index, list) =>
      Boolean(item.id) && list.findIndex((candidate) => candidate.id === item.id) === index
  );
}

function DashboardPhotoControl({
  url,
  photoAlt,
  addLabel,
  changeLabel,
  removeLabel,
  uploading,
  uploadingLabel,
  onChoose,
  onRemove,
}: {
  url?: string;
  photoAlt: string;
  addLabel: string;
  changeLabel: string;
  removeLabel: string;
  uploading: boolean;
  uploadingLabel: string;
  onChoose: () => void;
  onRemove: () => void;
}) {
  return (
    <div
      className="group relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl bg-slate-100 ring-1 ring-slate-200 "
      aria-busy={uploading}
    >
      {url && (
        <img
          src={url}
          alt={photoAlt}
          className="h-full w-full object-cover transition duration-200 pointer-fine:group-hover:scale-[1.02] pointer-fine:group-hover:brightness-75 pointer-fine:group-hover:blur-[1px] group-focus-within:scale-[1.02] group-focus-within:brightness-75 group-focus-within:blur-[1px]"
        />
      )}

      {!url && !uploading && (
        <button
          type="button"
          onClick={onChoose}
          aria-label={addLabel}
          title={addLabel}
          className="absolute inset-0 flex cursor-pointer items-center justify-center text-cyan-800 transition hover:bg-cyan-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-cyan-200 bg-white shadow-sm transition group-hover:scale-105 group-hover:border-cyan-300">
            <Plus className="h-5 w-5" aria-hidden />
          </span>
        </button>
      )}

      {url && !uploading && (
        <>
          <div className="absolute inset-0 hidden items-center justify-center gap-1 bg-slate-950/35 opacity-0 backdrop-blur-[1px] transition duration-200 group-hover:opacity-100 group-focus-within:opacity-100 pointer-fine:flex">
            <button
              type="button"
              onClick={onChoose}
              aria-label={changeLabel}
              title={changeLabel}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-cyan-800 shadow-lg">
                <Camera className="h-4 w-4" aria-hidden />
              </span>
            </button>
            <button
              type="button"
              onClick={onRemove}
              aria-label={removeLabel}
              title={removeLabel}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition hover:bg-rose-100/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-rose-600 shadow-lg">
                <Trash2 className="h-4 w-4" aria-hidden />
              </span>
            </button>
          </div>

          <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-slate-950/60 via-slate-950/20 to-transparent px-0.5 pb-1 pt-4 pointer-fine:hidden">
            <button
              type="button"
              onClick={onChoose}
              aria-label={changeLabel}
              title={changeLabel}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-cyan-800 shadow-md">
                <Camera className="h-4 w-4" aria-hidden />
              </span>
            </button>
            <button
              type="button"
              onClick={onRemove}
              aria-label={removeLabel}
              title={removeLabel}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-rose-600 shadow-md">
                <Trash2 className="h-4 w-4" aria-hidden />
              </span>
            </button>
          </div>
        </>
      )}

      {uploading && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/80 text-cyan-800 backdrop-blur-[2px]">
          <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden />
        </div>
      )}

      <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {uploading ? uploadingLabel : ""}
      </span>
    </div>
  );
}

function DashboardEntry({
  href,
  title,
  description,
  icon: Icon,
  badge,
}: {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  badge?: string;
}) {
  return (
    <Link href={href} className={styles.entry} aria-label={badge ? `${title} (${badge})` : title}>
      <span className={styles.entryIcon}><Icon aria-hidden /></span>
      <div className={styles.entryCopy}>
        <h2>{title}{badge ? <span className={styles.entryBadge}>{badge}</span> : null}</h2>
        <p>{description}</p>
      </div>
      <span className={styles.entryArrow}><ArrowRight aria-hidden /></span>
    </Link>
  );
}

export default function DashboardPage() {
  const { language, t } = useLanguage();
  const copy = dashboardCopy[language];
  const [profile, setProfile] = useState<DashboardProfile | null>(null);
  const [accountCapabilities, setAccountCapabilities] =
    useState<AccountCapabilities | null>(null);
  const pendingRequests = usePendingEmployerRequests(profile?.is_admin === true);
  const [loading, setLoading] = useState(true);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [deckInvites, setDeckInvites] = useState<DashboardYachtInvite[]>([]);
  const [myDecks, setMyDecks] = useState<DashboardDeck[]>([]);
  const [acceptingInviteId, setAcceptingInviteId] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function hydrateDeckAccess(crewProfile: any, userEmail?: string | null) {
    const normalizedEmail = (userEmail || crewProfile?.email || "").trim().toLowerCase();
    const inviteQueries = [];

    if (normalizedEmail) {
      inviteQueries.push(
        supabase
          .from("crew_invitations")
          .select("*")
          .eq("status", "pending")
          .eq("invited_email", normalizedEmail)
          .order("created_at", { ascending: false })
      );
    }

    if (crewProfile?.id) {
      inviteQueries.push(
        supabase
          .from("crew_invitations")
          .select("*")
          .eq("status", "pending")
          .eq("crew_profile_id", crewProfile.id)
          .order("created_at", { ascending: false })
      );
    }

    const inviteResponses = await Promise.all(inviteQueries);
    const inviteRows = uniqueById(inviteResponses.flatMap((response) => response.data || []));

    let membershipRows: any[] = [];
    if (crewProfile?.id) {
      const { data } = await supabase
        .from("yacht_crew_memberships")
        .select("*")
        .eq("crew_profile_id", crewProfile.id)
        .eq("status", "active")
        .order("created_at", { ascending: false });
      membershipRows = data || [];
    }

    const yachtIds = Array.from(
      new Set([
        ...inviteRows.map((item) => item.yacht_id),
        ...membershipRows.map((item) => item.yacht_id),
      ].filter(Boolean))
    );

    let yachtMap = new Map<string, any>();
    let profileMap = new Map<string, any>();

    if (yachtIds.length) {
      const { data: yachts } = await supabase
        .from("yachts")
        .select("id, name, owner_id")
        .in("id", yachtIds);
      yachtMap = new Map((yachts || []).map((yacht: any) => [yacht.id, yacht]));

      const ownerIds = Array.from(new Set((yachts || []).map((yacht: any) => yacht.owner_id).filter(Boolean)));
      if (ownerIds.length) {
        const { data: senders } = await supabase
          .from("profiles")
          .select("id, full_name, email, role")
          .in("id", ownerIds);
        profileMap = new Map((senders || []).map((sender: any) => [sender.id, sender]));
      }
    }

    setDeckInvites(
      inviteRows.map((invite: any) => {
        const yacht = yachtMap.get(invite.yacht_id);
        const sender = yacht?.owner_id ? profileMap.get(yacht.owner_id) : null;
        return {
          ...invite,
          yacht_name: yacht?.name || "BlueDeck yacht",
          sender_name: cleanDisplayName(sender) || sender?.email || "BlueDeck captain",
          sender_role: sender?.role || "Captain",
        };
      })
    );

    setMyDecks(
      membershipRows.map((membership) => ({
        id: membership.id,
        yacht_id: membership.yacht_id,
        yacht_name: yachtMap.get(membership.yacht_id)?.name || "BlueDeck yacht",
        position: membership.position,
        department: membership.department,
      }))
    );
  }

  async function loadDashboard() {
    setLoading(true);
    setLoadFailed(false);
    let redirecting = false;
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if ((!user && !userError) || isExpiredAuthSession(userError)) {
        redirecting = true;
        window.location.href = "/login";
        return;
      }
      if (userError) throw userError;
      if (!user) throw new Error("Account session could not be loaded.");

      // This request verifies access and synchronizes the server-owned account
      // records. Read those records only after it completes.
      const capabilities = await loadAccountCapabilities();
      if (!capabilities) throw new Error("Account access could not be loaded.");
      const profileResult = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();
      if (profileResult.error || !profileResult.data) {
        throw new Error("Account profile could not be loaded.");
      }

      let crewProfile: Record<string, any> | null = null;
      if (capabilities?.canUseCrewWorkspace === true) {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.access_token) {
          try {
            await fetch("/api/crew-profile/reconcile", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${session.access_token}`,
              },
            });
          } catch {
            // Reconciliation is a safe, idempotent legacy bridge. The regular
            // dashboard can still load when it is temporarily unavailable.
          }
        }

        const crewProfileResult = await supabase
          .from("crew_profiles")
          .select("id, full_name, phone, email, profile_photo_url")
          .eq("user_id", user.id)
          .maybeSingle();
        if (crewProfileResult.error) throw crewProfileResult.error;
        crewProfile = crewProfileResult.data;
      }

      let profileData = profileResult.data;

      const preferredName =
        cleanDisplayName(profileData) ||
        cleanDisplayName(crewProfile) ||
        (typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "") ||
        user.email;

      if (preferredName && profileData.full_name !== preferredName) {
        profileData = { ...profileData, full_name: preferredName };
      }

      const userMetadata = user.user_metadata as Record<string, unknown> | undefined;
      const rawProfilePhotoUrl = crewProfile?.profile_photo_url || "";
      const rawDashboardPhotoUrl = dashboardPhotoFromMetadata(
        userMetadata,
        rawProfilePhotoUrl,
      );
      const [profilePhotoUrl, dashboardPhotoUrl] =
        await signCrewPortfolioReferences(
          supabase,
          [rawProfilePhotoUrl, rawDashboardPhotoUrl],
          [user.id, crewProfile?.id],
          resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
        );
      if (!userMetadata || !Object.prototype.hasOwnProperty.call(userMetadata, "avatar_url")) {
        const stableAvatarPath = normalizeCrewPortfolioStoragePath(
          rawDashboardPhotoUrl,
          [user.id, crewProfile?.id],
          resolveSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL),
        );
        if (stableAvatarPath) {
          await supabase.auth.updateUser({ data: { avatar_url: stableAvatarPath } });
        }
      }

      setProfile({
        ...profileData,
        role: capabilities?.role || profileData?.role || "crew",
        crew_profile_id: crewProfile?.id,
        full_name: preferredName,
        email: profileData?.email || crewProfile?.email || user.email,
        phone: profileData?.phone || crewProfile?.phone || user.user_metadata?.phone || "",
        is_admin: user.app_metadata?.bluedeck_admin === true,
        profile_photo_url: profilePhotoUrl,
        dashboard_photo_url: dashboardPhotoUrl,
      });
      setAccountCapabilities(capabilities);
      if (capabilities?.canUseCrewWorkspace === true) {
        await hydrateDeckAccess(
          crewProfile,
          profileData?.email || crewProfile?.email || user.email,
        );
      } else {
        setDeckInvites([]);
        setMyDecks([]);
      }
    } catch {
      setLoadFailed(true);
    } finally {
      if (!redirecting) setLoading(false);
    }
  }

  async function saveDashboardPhoto(file: File) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      window.location.href = "/login";
      return;
    }

    setPhotoUploading(true);
    setPhotoError("");

    try {
      const result = await persistDashboardPhoto({
        user,
        file,
        crewProfileId: profile?.crew_profile_id,
        email: profile?.email,
        fullName: profile?.full_name,
      });

      setProfile((current) => ({
        ...(current || {}),
        crew_profile_id: result.crewProfileId || current?.crew_profile_id,
        dashboard_photo_url: result.photoUrl,
      }));
    } catch (error) {
      const message = error instanceof Error ? error.message : copy.photoUpdateFailed;
      setPhotoError(
        message === "Bucket not found"
          ? copy.photoStorageUnavailable
          : /^(Please choose a valid photo file\.|Please choose a JPG, PNG, WebP or AVIF photo\.|Please choose a photo smaller than 10 MB\.)$/.test(message)
            ? copy.photoInvalidFile
            : copy.photoUpdateFailed,
      );
    } finally {
      setPhotoUploading(false);
    }
  }

  async function removeDashboardPhoto() {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      window.location.href = "/login";
      return;
    }

    setPhotoUploading(true);
    setPhotoError("");
    try {
      await clearDashboardPhoto({
        user,
        fullName: profile?.full_name,
      });
      setProfile((current) => ({ ...(current || {}), dashboard_photo_url: "" }));
    } catch {
      setPhotoError(copy.photoRemoveFailed);
    } finally {
      setPhotoUploading(false);
    }
  }

  async function acceptDashboardInvite(invite: DashboardYachtInvite) {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      window.location.href = "/login";
      return;
    }

    if (!invite.token) {
      alert(copy.inviteLinkIncomplete);
      return;
    }

    setAcceptingInviteId(invite.id);
    try {
      const response = await fetch(
        `/api/crew-invitations/${encodeURIComponent(invite.token)}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        },
      );
      const payload: unknown = await response.json();
      const error =
        payload && typeof payload === "object"
          ? (payload as Record<string, unknown>).error
          : null;

      if (!response.ok) {
        alert(
          typeof error === "string"
            ? error
            : copy.inviteAcceptFailed,
        );
        return;
      }

      await loadDashboard();
    } catch {
      alert(copy.inviteAcceptFailed);
    } finally {
      setAcceptingInviteId("");
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(
    () =>
      subscribeDashboardPhotoUpdates((update) => {
        setProfile((current) => {
          if (!current || (current.id && current.id !== update.userId)) return current;

          return {
            ...current,
            crew_profile_id: update.crewProfileId || current.crew_profile_id,
            dashboard_photo_url: update.photoUrl,
            email: update.email || current.email,
            full_name: update.fullName || current.full_name,
            role: update.role || current.role,
          };
        });
      }),
    [],
  );

  if (loading) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="bd-app-page bd-ocean-shell min-h-screen p-10 text-slate-900"
      >
        <div className="bd-ocean-content">{t("dashboard.loading")}</div>
      </main>
    );
  }

  if (loadFailed || !accountCapabilities) {
    return (
      <main id="main-content" tabIndex={-1} className="bd-app-page bd-ocean-shell min-h-screen px-5 py-10 text-slate-900 sm:px-8">
        <section className="bd-ocean-content mx-auto max-w-2xl rounded-2xl border border-rose-200 bg-white p-6 shadow-sm" role="alert">
          <AlertCircle className="h-8 w-8 text-rose-700" aria-hidden />
          <h1 className="mt-4 text-2xl font-semibold text-[#071f3c]">{copy.loadFailedTitle}</h1>
          <p className="mt-3 text-slate-600">{copy.loadFailedDescription}</p>
          <button type="button" onClick={() => void loadDashboard()} className="bd-focus mt-6 inline-flex min-h-12 items-center gap-2 rounded-xl bg-cyan-700 px-5 py-3 font-bold text-white hover:bg-cyan-800">
            <RefreshCw className="h-5 w-5" aria-hidden />
            {copy.tryAgain}
          </button>
        </section>
      </main>
    );
  }

  const normalizedRole = profile?.role?.trim().toLowerCase() || "crew";
  const canManageYachts = accountCapabilities.canManageYachts;
  const canPostJobs = accountCapabilities.canPostJobs;
  const canApplyToJobs = accountCapabilities.canApplyToJobs;
  const hasCrewWorkspace =
    accountCapabilities?.canUseCrewWorkspace === true;
  const roleLabel =
    normalizedRole === "captain"
      ? t("login.roleCaptain")
      : normalizedRole === "management"
        ? t("login.roleManagement")
          : normalizedRole === "owner"
            ? t("login.roleOwner")
            : t("login.roleCrew");
  const dashboardCardClass =
    "bd-focus bd-dashboard-card rounded-2xl p-6 transition-colors [&>h2]:text-xl [&>h2]:tracking-[-0.02em] [&>p]:text-sm";
  const inviteSenderRole = deckInvites[0]?.sender_role?.trim().toLowerCase();
  const inviteSenderRoleLabel =
    inviteSenderRole === "owner"
      ? t("login.roleOwner")
      : inviteSenderRole === "management"
        ? t("login.roleManagement")
        : inviteSenderRole === "crew"
          ? t("login.roleCrew")
          : t("login.roleCaptain");

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`bd-app-page bd-page-gutter ${styles.page}`}
    >
      <div className={`bd-page-frame ${styles.shell}`}>
        <header className={styles.header}>
          <h1 className="sr-only">{t("dashboard.myDashboard")}</h1>
          <div className={styles.identity}>
            <DashboardPhotoControl
              url={profile?.dashboard_photo_url}
              photoAlt={`${profile?.full_name || t("topbar.accountFallback")} — ${t("dashboard.profilePhoto")}`}
              addLabel={`${t("topbar.addPhoto")} — ${t("dashboard.profilePhoto")}`}
              changeLabel={`${t("topbar.changePhoto")} — ${t("dashboard.profilePhoto")}`}
              removeLabel={`${t("topbar.removePhoto")} — ${t("dashboard.profilePhoto")}`}
              uploading={photoUploading}
              uploadingLabel={t("dashboard.updatingPhoto")}
              onChoose={() => fileInputRef.current?.click()}
              onRemove={() => void removeDashboardPhoto()}
            />
            <div className={styles.identityDetails}>
              <p className={styles.name} data-i18n-ignore>
                {profile?.full_name || profile?.email}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className={styles.role}>
                  <span className="sr-only">{t("dashboard.role")}: </span>
                  <span data-i18n-ignore>{roleLabel}</span>
                </div>
                {hasCrewWorkspace ? <TeamCouplePanel /> : null}
              </div>
            </div>
          </div>
            {photoError ? (
              <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{photoError}</p>
            ) : null}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              aria-label={
                profile?.dashboard_photo_url
                  ? `${t("topbar.changePhoto")} — ${t("dashboard.profilePhoto")}`
                  : `${t("topbar.addPhoto")} — ${t("dashboard.profilePhoto")}`
              }
              disabled={photoUploading}
              className="sr-only"
              tabIndex={-1}
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) await saveDashboardPhoto(file);
              }}
            />
        </header>

        {hasCrewWorkspace ? (
          <div className={styles.personalLinks}>
            <DashboardEntry
              href="/profile"
              title={t("topbar.myProfile")}
              description={copy.profileDescription}
              icon={UserRound}
            />
            <DashboardEntry
              href="/my-blue"
              title={t("topbar.myBlue")}
              description={copy.galleryDescription}
              icon={Camera}
            />
          </div>
        ) : null}

        {hasCrewWorkspace && (deckInvites.length > 0 || myDecks.length > 0) ? (
          <div className={styles.deckAccess}>
          {hasCrewWorkspace && deckInvites.length > 0 ? (
            <div className="bd-dashboard-card rounded-2xl p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-700 text-white shadow-lg shadow-cyan-950/15">
                  <UserPlus className="h-6 w-6" />
                </div>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-amber-800">
                  {copy.inviteBadge}
                </span>
              </div>
              <h2 className="mt-5 text-3xl font-semibold text-slate-950">
                {copy.inviteTitle}
              </h2>
              <div className="mt-4 rounded-2xl border border-cyan-100 bg-white/72 p-4">
                <p className="text-sm font-semibold leading-6 text-slate-600">
                  {language === "tr" ? (
                    <>
                      <span data-i18n-ignore className="font-black text-slate-950">
                        {deckInvites[0].yacht_name === "BlueDeck yacht"
                          ? copy.blueDeckYacht
                          : deckInvites[0].yacht_name}
                      </span>{" "}
                      tarafından{" "}
                      <span className="font-black text-cyan-800">
                        {deckInvites[0].position || copy.crewDuty}
                      </span>{" "}
                      görevi için davet edildiniz.
                    </>
                  ) : (
                    <>
                      {copy.invitedBy}{" "}
                      <span data-i18n-ignore className="font-black text-slate-950">
                        {deckInvites[0].yacht_name}
                      </span>{" "}
                      {copy.invitedFor}{" "}
                      <span className="font-black text-cyan-800">
                        {deckInvites[0].position || copy.crewDuty}
                      </span>
                      .
                    </>
                  )}
                </p>
                <div className="mt-3 space-y-1 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
                  <p>
                    {copy.sent}:{" "}
                    {deckInvites[0].created_at
                      ? new Date(deckInvites[0].created_at).toLocaleDateString(
                          language === "tr" ? "tr-TR" : "en-GB",
                        )
                      : "-"}
                  </p>
                  <p>
                    {copy.from}:{" "}
                    <span data-i18n-ignore>
                      {inviteSenderRoleLabel} ·{" "}
                      {deckInvites[0].sender_name === "BlueDeck captain"
                        ? copy.blueDeckCaptain
                        : deckInvites[0].sender_name || copy.blueDeckCaptain}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => acceptDashboardInvite(deckInvites[0])}
                disabled={acceptingInviteId === deckInvites[0].id}
                className="bd-focus bd-primary-action mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-black text-white transition disabled:opacity-60"
              >
                <CheckCircle2 className="h-5 w-5" />
                {acceptingInviteId === deckInvites[0].id
                  ? copy.acceptingInvite
                  : copy.acceptInvite}
              </button>
            </div>
          ) : hasCrewWorkspace && myDecks.length > 0 ? (
            <Link
              href="/crew/tasks"
              className={dashboardCardClass}
            >
              <Ship className="h-8 w-8 text-cyan-700" />
              <h2 className="mt-5 text-3xl font-semibold text-slate-950">
                {t("topbar.myDeck")}
              </h2>
              <p className="mt-3 leading-7 text-slate-600">
                <span data-i18n-ignore>
                  {myDecks[0].yacht_name === "BlueDeck yacht"
                    ? copy.blueDeckYacht
                    : myDecks[0].yacht_name}
                </span>
                {myDecks[0].position ? (
                  <>
                    {" · "}
                    <span>{myDecks[0].position}</span>
                  </>
                ) : null}
              </p>
              {myDecks.length > 1 && (
                <p className="mt-3 inline-flex rounded-full bg-cyan-50 px-3 py-1 text-xs font-black uppercase tracking-[0.14em] text-cyan-800">
                  {copy.additionalDecks(myDecks.length - 1)}
                </p>
              )}
            </Link>
          ) : null}
          </div>
        ) : null}

        {canManageYachts ? (
          <Link
            href="/yachts"
            className={styles.workspaceRibbon}
            aria-labelledby="dashboard-workspace-title"
          >
            <Image
              src="/media/dashboard-workspace-ribbon.webp"
              alt=""
              fill
              sizes="100vw"
              className={styles.workspaceImage}
            />
            <div className={styles.workspaceContent}>
              <ShipWheel className={styles.workspaceIcon} aria-hidden />
              <div className={styles.workspaceCopy}>
                <h2 id="dashboard-workspace-title">{t("topbar.captainWorkspace")}</h2>
                <p>{copy.captainWorkspaceDescription}</p>
                <span className={styles.workspaceAction}>
                  {copy.openWorkspace}<ArrowRight aria-hidden />
                </span>
              </div>
            </div>
          </Link>
        ) : null}

        {canPostJobs || canApplyToJobs || hasCrewWorkspace ? (
          <div className={styles.careerLinks}>
            {canPostJobs ? (
              <DashboardEntry
                href="/hiring"
                title={t("dashboard.hiring")}
                description={copy.hiringDescription}
                icon={BriefcaseBusiness}
              />
            ) : null}
            {canApplyToJobs ? (
              <DashboardEntry
                href="/portal/applications"
                title={copy.applicationsTitle}
                description={copy.applicationsDescription}
                icon={ClipboardCheck}
              />
            ) : null}
            {hasCrewWorkspace ? (
              <DashboardEntry
                href="/contracts"
                title={t("topbar.contracts")}
                description={copy.contractsDescription}
                icon={FileText}
              />
            ) : null}
          </div>
        ) : null}

        {profile?.is_admin ? (
          <div className={styles.adminLinks} data-i18n-ignore>
            <DashboardEntry
              href="/admin/blog"
              title={language === "tr" ? "Blog yönetimi" : "Blog studio"}
              description={language === "tr"
                ? "Yazı oluşturun, kapak ekleyin, önizleyin ve yayınlarınızı yönetin."
                : "Create articles, add covers, preview and manage your publications."}
              icon={NotebookPen}
            />
            <DashboardEntry
              href="/admin/contact-messages"
              title={language === "tr" ? "İletişim mesajları" : "Contact messages"}
              description={language === "tr"
                ? "Gelen mesajları okuyun, işaretleyin ve arşivleyin."
                : "Read, mark and archive incoming contact messages."}
              icon={Inbox}
            />
            <DashboardEntry
              href="/admin/employer-access"
              title={t("dashboard.employerApprovals")}
              description={t("dashboard.employerApprovalsText")}
              icon={ShieldCheck}
              badge={pendingRequests ? pendingEmployerRequestsLabel(pendingRequests, language) : undefined}
            />
          </div>
        ) : null}
      </div>
    </main>
  );
}
