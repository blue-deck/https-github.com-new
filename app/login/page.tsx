"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { CheckCircle2, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UserRound } from "lucide-react";
import { BlueDeckMark } from "../components/BlueDeckLogo";
import { TurnstileWidget } from "../components/TurnstileWidget";
import { useLanguage } from "../components/LanguageProvider";
import type { TranslationKey } from "../lib/i18n";
import { safeInternalPath } from "../lib/site";
import {
  supabase,
  terminatePersistedSupabaseBrowserSession,
} from "../lib/supabase";
import { currentLegalAcceptance } from "../lib/legalPolicies";
import { chooseOwnDevice, isOwnDevice } from "../lib/ownDevice";
import { useTurnstileConfiguration } from "../lib/useTurnstileConfiguration";
import { accountType } from "../lib/accountTypes";
import {
  isMarketplaceAccountRole,
  marketplaceAccountRoles,
} from "../lib/marketplaceCapabilities";
import { isStrongPassword } from "../lib/passwordRules";
import { PositionSelect } from "../components/PositionSelect";
import { getDefaultPositionForAccountType } from "../lib/yachtOperations";
import {
  parseWebSessionLogoutMarker,
  resolveWebSessionId,
  WEB_SESSION_ACTIVITY_STORAGE_KEY,
  WEB_SESSION_IDLE_LOCK_STORAGE_KEY,
  WEB_SESSION_LOGOUT_STORAGE_KEY,
  type WebSessionLogoutMarker,
} from "../lib/webSessionInactivity";

type AuthMode = "login" | "signup";

/** The kind of a device stays the same while the page is open. */
const neverChanges = () => () => {};

const crewFeatureBullets = [
  "login.bullet1",
  "login.bullet2",
  "login.bullet3",
] satisfies TranslationKey[];

const employerFeatureBullets = [
  "login.employerBullet1",
  "login.employerBullet2",
  "login.employerBullet3",
] satisfies TranslationKey[];

export default function LoginPage() {
  const { language, t } = useLanguage();
  const {
    ready: turnstileReady,
    enabled: turnstileEnabled,
    siteKey: turnstileSiteKey,
    unavailable: turnstileUnavailable,
    retry: retryTurnstileConfiguration,
  } = useTurnstileConfiguration();
  const router = useRouter();
  const formTitleId = useId();
  const fullNameId = useId();
  const roleId = useId();
  const positionId = useId();
  const emailId = useId();
  const passwordId = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("");
  const [position, setPosition] = useState("");
  const [mode, setMode] = useState<AuthMode>("login");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  // On a phone it is on from the start, on a computer the member decides.
  const usuallyStays = useSyncExternalStore(neverChanges, isOwnDevice, () => false);
  const [chosenStay, setChosenStay] = useState<boolean | null>(null);
  const staySignedIn = chosenStay ?? usuallyStays;
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [website, setWebsite] = useState("");
  const [notice, setNotice] = useState("");
  const [nextPath, setNextPath] = useState("/dashboard");
  const passwordStrength = useMemo(() => getPasswordStrength(password, t), [password, t]);
  const featureBullets =
    mode === "signup" && ["owner", "management"].includes(role)
      ? employerFeatureBullets
      : crewFeatureBullets;
  const forgotPasswordHref = email.trim()
    ? `/forgot-password?email=${encodeURIComponent(email.trim().toLowerCase())}`
    : "/forgot-password";

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const requestedMode = searchParams.get("mode");
    const requestedRole = searchParams.get("role");
    const requestedNext = safeInternalPath(searchParams.get("next"));
    const isPasswordRecovery =
      requestedMode === "recovery" ||
      searchParams.get("type") === "recovery" ||
      hashParams.get("type") === "recovery";

    if (isPasswordRecovery) {
      window.location.replace(
        `/reset-password${window.location.search}${window.location.hash}`,
      );
      return;
    }

    if (requestedMode !== "signup") return;

    const frame = window.requestAnimationFrame(() => {
      setNextPath(requestedNext);
      setMode("signup");

      if (isMarketplaceAccountRole(requestedRole)) {
        setRole(requestedRole);
        setPosition(getDefaultPositionForAccountType(requestedRole));
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const requestedNext = safeInternalPath(searchParams.get("next"));
    const isPasswordRecovery =
      searchParams.get("mode") === "recovery" ||
      searchParams.get("type") === "recovery" ||
      hashParams.get("type") === "recovery";
    let active = true;

    setNextPath(requestedNext);

    async function redirectAuthenticatedUser() {
      if (isPasswordRecovery) return;

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;

      let logoutMarker: WebSessionLogoutMarker | null = null;
      try {
        logoutMarker = parseWebSessionLogoutMarker(
          window.localStorage.getItem(WEB_SESSION_LOGOUT_STORAGE_KEY),
        );
      } catch {
        // Storage can be unavailable in privacy modes.
      }

      const sessionId = session
        ? resolveWebSessionId(session.access_token, session.user.id)
        : "";
      const tombstonedSession = Boolean(
        sessionId && logoutMarker?.sessionId === sessionId,
      );
      if (tombstonedSession) {
        const cleared = await terminatePersistedSupabaseBrowserSession(
          session?.access_token,
          session?.refresh_token,
          sessionId,
        );
        if (!cleared) {
          window.location.reload();
          return;
        }
        return;
      }

      if (session) router.replace(requestedNext);
    }

    void redirectAuthenticatedUser();

    return () => {
      active = false;
    };
  }, [router]);

  async function submit() {
    if (loading) return;
    setNotice("");

    if (!email || !password) {
      setNotice(t("login.notice.emailPassword"));
      return;
    }

    if (mode === "signup" && (!fullName.trim() || !role || !position)) {
      setNotice(t("login.notice.required"));
      return;
    }

    if (mode === "signup" && !acceptedPrivacy) {
      setNotice(t("login.notice.privacy"));
      return;
    }

    if (mode === "signup" && !isStrongPassword(password)) {
      setNotice(t("login.notice.signupPassword"));
      return;
    }

    if (!turnstileReady || (turnstileEnabled && !captchaToken)) {
      setNotice(t("login.notice.completeSecurity"));
      return;
    }

    setLoading(true);

    if (mode === "login") {
      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            captchaToken,
          }),
        });
        const result = (await response.json()) as {
          error?: string;
          code?: string;
          accessToken?: string;
          refreshToken?: string;
        };

        if (
          !response.ok ||
          result.error ||
          !result.accessToken ||
          !result.refreshToken
        ) {
          setLoading(false);
          setCaptchaToken("");
          setCaptchaAttempt((attempt) => attempt + 1);
          setNotice(
            authNotice(
              result.code,
              t,
              "login.notice.loginService",
            ),
          );
          return;
        }

        const { error: sessionError } = await supabase.auth.setSession({
          access_token: result.accessToken,
          refresh_token: result.refreshToken,
        });
        setLoading(false);
        if (sessionError) {
          setCaptchaToken("");
          setCaptchaAttempt((attempt) => attempt + 1);
          setNotice(t("login.notice.loginService"));
          return;
        }

        try {
          window.localStorage.removeItem(WEB_SESSION_ACTIVITY_STORAGE_KEY);
          window.localStorage.removeItem(WEB_SESSION_IDLE_LOCK_STORAGE_KEY);
          window.localStorage.removeItem(WEB_SESSION_LOGOUT_STORAGE_KEY);
        } catch {
          // The global session guard maintains an in-memory fallback.
        }
        chooseOwnDevice(staySignedIn);

        window.location.href = nextPath;
      } catch {
        setLoading(false);
        setCaptchaToken("");
        setCaptchaAttempt((attempt) => attempt + 1);
        setNotice(t("login.notice.loginService"));
      }

      return;
    }

    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          fullName: fullName.trim(),
          role,
          position,
          next: nextPath,
          captchaToken,
          website,
          legalAcceptance: currentLegalAcceptance(),
        }),
      });

      const result = (await response.json()) as {
        error?: string;
        code?: string;
        userId?: string | null;
        needsEmailConfirmation?: boolean;
      };

      if (!response.ok || result.error) {
        setLoading(false);
        setNotice(signupNotice(result.code, response.status, t));
        setCaptchaToken("");
        setCaptchaAttempt((attempt) => attempt + 1);
        return;
      }

      setLoading(false);

      if (result.needsEmailConfirmation) {
        setNotice(t("login.notice.confirmEmail"));
        setCaptchaToken("");
        setCaptchaAttempt((attempt) => attempt + 1);
        setMode("login");
        return;
      }

      setNotice(t("login.notice.accountCreated"));
      setCaptchaToken("");
      setCaptchaAttempt((attempt) => attempt + 1);
      setMode("login");
    } catch {
      setLoading(false);
      setNotice(t("login.notice.createFailed"));
      setCaptchaToken("");
      setCaptchaAttempt((attempt) => attempt + 1);
    }
  }

  function clearSecurityNotice() {
    setNotice((current) => [t("login.notice.completeSecurity"), t("login.notice.securityError")].includes(current) ? "" : current);
  }

  async function resendConfirmation() {
    if (loading) return;
    if (!email) {
      setNotice(t("login.notice.enterEmail"));
      return;
    }
    if (!turnstileReady || (turnstileEnabled && !captchaToken)) {
      setNotice(t("login.notice.completeSecurity"));
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/resend-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          next: nextPath,
          captchaToken,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        error?: string;
        code?: string;
      };

      setNotice(
        !response.ok || result.error || result.ok !== true
          ? authNotice(result.code, t, "login.notice.resendFailed")
          : t("login.notice.confirmationSent"),
      );
    } catch {
      setNotice(t("login.notice.resendFailed"));
    } finally {
      setLoading(false);
      setCaptchaToken("");
      setCaptchaAttempt((attempt) => attempt + 1);
    }
  }

  return (
    <>
      <main
        id="main-content"
        className="bd-site-shell min-h-screen overflow-x-clip text-slate-900"
      >
      <div className="bd-ocean-content bd-page-frame bd-page-gutter mx-auto grid min-h-[calc(100dvh-var(--public-header-height))] max-w-6xl items-center gap-8 px-5 py-8 lg:grid-cols-[1fr_460px] lg:px-8">
        <section className="hidden lg:block">
          <p className="bd-kicker">{t("login.heroEyebrow")}</p>
          <h2 className="bd-serif mt-5 max-w-3xl text-6xl font-normal leading-tight text-[#071f3c]">
            {t("login.heroTitle")}
          </h2>
          <div className="mt-8 grid max-w-2xl gap-3 text-sm text-slate-700">
            {featureBullets.map((item) => (
              <div
                key={item}
                className="flex items-center gap-3 rounded-xl border border-[var(--bluedeck-tint-line)] bg-[var(--bluedeck-tint)] px-4 py-3"
              >
                <CheckCircle2 className="h-5 w-5 text-[var(--bluedeck-accent-on-light)]" aria-hidden />
                {t(item)}
              </div>
            ))}
          </div>
        </section>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          aria-labelledby={formTitleId}
          className="relative w-full rounded-2xl border border-[#071f3c]/10 bg-white p-6 shadow-xl shadow-[#071f3c]/8 sm:p-8"
        >
          <div className="flex items-center gap-3">
            <BlueDeckMark className="h-14 w-16 rounded-xl" imageClassName="p-1" />
            <div>
              <p className="font-semibold text-slate-950">BlueDeck</p>
              <p className="text-xs text-slate-500">{t("login.secureAccess")}</p>
            </div>
          </div>

          <div
            role="group"
            aria-label={t("login.secureAccess")}
            className="mt-7 grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                if (mode === "login") return;
                setMode("login");
                setCaptchaToken("");
                clearSecurityNotice();
              }}
              aria-pressed={mode === "login"}
              className={`bd-focus min-h-11 rounded-lg px-4 py-2.5 text-sm font-semibold ${mode === "login" ? "bg-[var(--bluedeck-tint-strong)] text-[var(--bluedeck-accent-on-light)] shadow-sm" : "text-slate-600 hover:bg-white"}`}
            >
              {t("login.tabLogin")}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                if (mode === "signup") return;
                setMode("signup");
                setCaptchaToken("");
                clearSecurityNotice();
                setCaptchaAttempt((attempt) => attempt + 1);
              }}
              aria-pressed={mode === "signup"}
              className={`bd-focus min-h-11 rounded-lg px-4 py-2.5 text-sm font-semibold ${mode === "signup" ? "bg-[var(--bluedeck-tint-strong)] text-[var(--bluedeck-accent-on-light)] shadow-sm" : "text-slate-600 hover:bg-white"}`}
            >
              {t("login.tabSignup")}
            </button>
          </div>

          <h1 id={formTitleId} className="mt-7 text-3xl font-semibold text-slate-950">
            {mode === "login" ? t("login.welcomeBack") : t("login.createTitle")}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {mode === "login" ? t("login.loginIntro") : t("login.signupIntro")}
          </p>

          <div className="mt-6 space-y-4">
            {mode === "signup" && (
              <>
                <AuthField
                  htmlFor={fullNameId}
                  icon={<UserRound className="h-5 w-5" aria-hidden />}
                  label={t("login.fullName")}
                  required
                >
                  <input
                    id={fullNameId}
                    value={fullName}
                    required
                    autoComplete="name"
                    onChange={(event) => setFullName(event.target.value)}
                    className="min-h-12 w-full bg-transparent text-slate-950 outline-none placeholder:text-slate-400"
                    placeholder={t("login.fullName")}
                  />
                </AuthField>
                <div className="block">
                  <label
                    htmlFor={roleId}
                    className="mb-2 block select-text text-sm text-slate-600"
                  >
                    {t("login.accountType")}{" "}
                    <span aria-hidden="true" className="text-rose-500">*</span>
                  </label>
                  <select
                    id={roleId}
                    value={role}
                    required
                    onChange={(event) => {
                      const nextRole = event.target.value;
                      setRole(nextRole);
                      setPosition(getDefaultPositionForAccountType(nextRole));
                    }}
                    className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none focus:border-[var(--bluedeck-action)] focus:ring-4 focus:ring-cyan-100"
                  >
                    <option value="">{t("login.selectAccountType")}</option>
                    {marketplaceAccountRoles.map((value) => (
                      <option key={value} value={value} data-i18n-ignore>
                        {accountType(value, language).name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="block">
                  <label
                    htmlFor={positionId}
                    className="mb-2 block select-text text-sm text-slate-600"
                  >
                    {t("login.position")}{" "}
                    <span aria-hidden="true" className="text-rose-500">*</span>
                  </label>
                  <PositionSelect
                    control={{ id: positionId }}
                    value={position}
                    required
                    placeholder={t("login.selectPosition")}
                    onChange={setPosition}
                    className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-950 outline-none focus:border-[var(--bluedeck-action)] focus:ring-4 focus:ring-cyan-100"
                  />
                </div>
              </>
            )}

            <AuthField
              htmlFor={emailId}
              icon={<Mail className="h-5 w-5" aria-hidden />}
              label={t("login.email")}
              required
            >
              <input
                id={emailId}
                value={email}
                type="email"
                required
                autoComplete="email"
                onChange={(event) => setEmail(event.target.value)}
                className="min-h-12 w-full bg-transparent text-slate-950 outline-none placeholder:text-slate-400"
                placeholder="you@example.com"
              />
            </AuthField>

            <AuthField
              htmlFor={passwordId}
              icon={<LockKeyhole className="h-5 w-5" aria-hidden />}
              label={t("login.password")}
              required
            >
              <input
                id={passwordId}
                value={password}
                type={showPassword ? "text" : "password"}
                required
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                onChange={(event) => setPassword(event.target.value)}
                className="min-h-12 w-full bg-transparent text-slate-950 outline-none placeholder:text-slate-400"
                placeholder={
                  mode === "login"
                    ? t("login.password")
                    : t("login.minimumSignupPassword")
                }
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? t("settings.hidePassword") : t("settings.showPassword")}
                aria-controls={passwordId}
                aria-pressed={showPassword}
                className="bd-focus flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-[var(--bluedeck-accent-on-light)]"
              >
                {showPassword ? <EyeOff className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
              </button>
            </AuthField>

            {mode === "login" && (
              <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-6 text-slate-700">
                <input
                  type="checkbox"
                  checked={staySignedIn}
                  onChange={(event) => setChosenStay(event.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-cyan-700"
                />
                <span>
                  {t("login.staySignedIn")}
                  <small className="block text-xs leading-5 text-slate-500">
                    {t("login.sharedDevice")}
                  </small>
                </span>
              </label>
            )}

            {mode === "signup" && (
              <>
                <PasswordStrengthMeter strength={passwordStrength} />
                <p className="rounded-xl border border-[var(--bluedeck-tint-line)] bg-[var(--bluedeck-tint)] px-4 py-3 text-xs leading-5 text-slate-600">
                  {t("login.passwordRequirements")}
                </p>
              </>
            )}

            {mode === "signup" && (
              <label className="flex min-h-11 items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                <input
                  type="checkbox"
                  checked={acceptedPrivacy}
                  required
                  onChange={(event) => setAcceptedPrivacy(event.target.checked)}
                  className="mt-1 h-4 w-4 accent-cyan-600"
                />
                <span>
                  {t("login.legalAgree")}{" "}
                  <Link href="/privacy" className="bd-focus rounded-sm font-semibold text-[var(--bluedeck-accent-on-light)]">
                    {t("login.privacyPolicy")}
                  </Link>
                  {" "}{t("login.legalAnd")}{" "}
                  <Link href="/terms" className="bd-focus rounded-sm font-semibold text-[var(--bluedeck-accent-on-light)]">
                    {t("login.termsOfUse")}
                  </Link>
                  . <span aria-hidden="true" className="text-rose-500">*</span>
                </span>
              </label>
            )}

            {mode === "signup" && (
              <input
                name="website"
                tabIndex={-1}
                aria-hidden="true"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                className="pointer-events-none absolute -left-[10000px] h-px w-px opacity-0"
                autoComplete="off"
              />
            )}

            {turnstileEnabled && turnstileSiteKey ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <ShieldCheck className="h-4 w-4 text-[var(--bluedeck-accent-on-light)]" aria-hidden />
                  {t("login.security")}
                </div>
                <TurnstileWidget
                  key={`${mode}-${captchaAttempt}`}
                  siteKey={turnstileSiteKey}
                  retryLabel={t("login.securityRetry")}
                  retryingLabel={t("login.securityRetrying")}
                  action={mode === "signup" ? "signup" : "account_access"}
                  className="min-h-[65px]"
                  onVerify={(token) => {
                    setCaptchaToken(token);
                    clearSecurityNotice();
                  }}
                  onRetry={clearSecurityNotice}
                  onExpire={() => setCaptchaToken("")}
                  onError={() => {
                    setCaptchaToken("");
                    setNotice(t("login.notice.securityError"));
                  }}
                />
                <p className="mt-2 text-xs leading-5 text-slate-500">{t("login.securityAutomatic")}</p>
              </div>
            ) : null}

            {turnstileUnavailable && (
              <div role="status" className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <p>{t("login.notice.securityError")}</p>
                <button type="button" onClick={retryTurnstileConfiguration} className="bd-focus mt-2 min-h-11 rounded-lg px-2 font-semibold text-cyan-800 underline underline-offset-4">
                  {t("login.securityRetry")}
                </button>
              </div>
            )}

            {notice && (
              <div
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="rounded-xl border border-cyan-300/30 bg-cyan-50 p-4 text-sm leading-6 text-slate-700"
              >
                {notice}
                {notice === t("login.notice.suspended") ? (
                  <Link href="/support" className="bd-focus mt-2 flex min-h-11 items-center rounded-lg font-semibold text-[var(--bluedeck-accent-on-light)]">
                    {t("login.contactSupport")}
                  </Link>
                ) : null}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || !turnstileReady || (turnstileEnabled && !captchaToken)}
              aria-busy={loading}
              className="bd-focus bd-primary-action min-h-12 w-full rounded-xl px-5 py-3 font-bold text-white transition disabled:cursor-wait disabled:opacity-60"
            >
              {loading ? t("login.wait") : mode === "login" ? t("login.loginButton") : t("login.createButton")}
            </button>

            <div className="flex flex-wrap justify-between gap-3 text-sm">
              <Link href={forgotPasswordHref} className="bd-focus inline-flex min-h-11 items-center rounded-lg px-1 font-semibold text-[var(--bluedeck-accent-on-light)]">
                {t("login.forgot")}
              </Link>
              <button type="button" disabled={loading || !turnstileReady || (turnstileEnabled && !captchaToken)} onClick={resendConfirmation} className="bd-focus min-h-11 rounded-lg px-1 font-semibold text-slate-600 disabled:cursor-not-allowed disabled:opacity-50">
                {t("login.resend")}
              </button>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--bluedeck-accent-on-light)]" aria-hidden />
              {t("login.protection")}
            </div>
          </div>
        </form>
      </div>
      </main>
    </>
  );
}

function AuthField({
  htmlFor,
  label,
  icon,
  children,
  required = false,
}: {
  htmlFor: string;
  label: string;
  icon: ReactNode;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div className="block">
      <label
        htmlFor={htmlFor}
        className="mb-2 block select-text text-sm text-slate-600"
      >
        {label}{" "}
        {required ? <span aria-hidden="true" className="text-rose-500">*</span> : null}
      </label>
      <span className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 text-[var(--bluedeck-accent-on-light)] focus-within:border-[var(--bluedeck-action)] focus-within:ring-4 focus-within:ring-cyan-100">
        {icon}
        {children}
      </span>
    </div>
  );
}

function PasswordStrengthMeter({ strength }: { strength: PasswordStrength }) {
  const { t } = useLanguage();

  if (!strength.visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
    >
      <div className="flex items-center justify-between gap-3 text-xs font-black uppercase tracking-[0.12em]">
        <span className="text-slate-500">{t("password.strength")}</span>
        <span className={strength.textClass}>{strength.label}</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            aria-hidden="true"
            className={`h-2 rounded-full transition ${index < strength.score ? strength.barClass : "bg-slate-200"}`}
          />
        ))}
      </div>
    </div>
  );
}

type PasswordStrength = {
  visible: boolean;
  score: number;
  label: string;
  barClass: string;
  textClass: string;
};

function getPasswordStrength(password: string, t: (key: TranslationKey) => string): PasswordStrength {
  if (!password) {
    return { visible: false, score: 0, label: "", barClass: "bg-slate-200", textClass: "text-slate-500" };
  }

  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password) && /[a-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;

  if (password.length < 8 || checks <= 1) {
    return { visible: true, score: 1, label: t("password.weak"), barClass: "bg-rose-500", textClass: "text-rose-600" };
  }

  if (checks <= 3) {
    return { visible: true, score: 2, label: t("password.medium"), barClass: "bg-amber-500", textClass: "text-amber-600" };
  }

  return { visible: true, score: 3, label: t("password.strong"), barClass: "bg-emerald-500", textClass: "text-emerald-600" };
}

function authNotice(
  code: string | undefined,
  t: (key: TranslationKey) => string,
  fallback: TranslationKey,
) {
  if (code === "invalid_credentials") {
    return t("login.notice.invalidCredentials");
  }
  if (code === "email_not_confirmed") {
    return t("login.notice.emailNotConfirmed");
  }
  if (code === "account_suspended") {
    return t("login.notice.suspended");
  }
  if (code === "weak_password") {
    return t("login.notice.passwordUpgrade");
  }
  if (code === "captcha_required") {
    return t("login.notice.completeSecurity");
  }
  if (code === "captcha_failed") {
    return t("login.notice.securityError");
  }
  if (
    code === "rate_limited" ||
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit"
  ) {
    return t("login.notice.rateLimited");
  }
  return t(fallback);
}

function signupNotice(
  code: string | undefined,
  status: number,
  t: (key: TranslationKey) => string,
) {
  if (code === "email_in_use") return t("login.notice.emailInUse");
  if (code === "weak_password") return t("login.notice.signupPassword");
  if (code === "name_refused") return t("login.notice.nameRefused");
  if (code === "captcha_required") {
    return t("login.notice.completeSecurity");
  }
  if (code === "captcha_failed") return t("login.notice.securityError");
  if (code === "rate_limited" || status === 429) {
    return t("login.notice.rateLimited");
  }
  return t("login.notice.accountFailed");
}
