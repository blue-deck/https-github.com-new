"use client";

import {
  CircleCheck,
  LoaderCircle,
  MailCheck,
  MailWarning,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "../../components/LanguageProvider";
import { ButtonLink } from "../../components/ui/Button";
import { Page } from "../../components/ui/Page";
import { EmptyState } from "../../components/ui/State";
import { confirmLink, type ConfirmResult } from "./emailLink";

type Outcome = ConfirmResult["outcome"];
type Texts = { title: string; text: string; action: string };

const copy: Record<"en" | "tr", Record<Outcome, Texts> & { wait: string }> = {
  en: {
    wait: "One moment…",
    activated: {
      title: "Your account is active",
      text: "Log in with your e-mail address and password.",
      action: "Log in",
    },
    link_expired: {
      title: "This link no longer works",
      text: "It has expired or was used before. If your account is active already, just log in. Otherwise you can ask for a new e-mail there.",
      action: "Log in",
    },
    email_half: {
      title: "One more link",
      text: "This address is confirmed. Now open the link we sent to your other address.",
      action: "Settings",
    },
    email_changed: {
      title: "Your new address works",
      text: "Log in with the new e-mail address from now on. Your password stays the same.",
      action: "Continue",
    },
    email_link_expired: {
      title: "This link no longer works",
      text: "It has expired or was used before. Have a look at your settings: if the old address is still there, start again and open both links within an hour.",
      action: "Settings",
    },
  },
  tr: {
    wait: "Bir saniye…",
    activated: {
      title: "Hesabınız açıldı",
      text: "E-posta adresiniz ve şifrenizle giriş yapın.",
      action: "Giriş yap",
    },
    link_expired: {
      title: "Bu bağlantı artık çalışmıyor",
      text: "Süresi dolmuş ya da daha önce kullanılmış. Hesabınız açıldıysa giriş yapmanız yeterli. Açılmadıysa giriş sayfasından yeni e-posta isteyebilirsiniz.",
      action: "Giriş yap",
    },
    email_half: {
      title: "Bir bağlantı kaldı",
      text: "Bu adres onaylandı. Şimdi diğer adresinize gönderdiğimiz bağlantıyı açın.",
      action: "Ayarlar",
    },
    email_changed: {
      title: "Yeni adresiniz geçerli",
      text: "Bundan sonra yeni e-posta adresinizle giriş yapın. Şifreniz aynı kaldı.",
      action: "Devam et",
    },
    email_link_expired: {
      title: "Bu bağlantı artık çalışmıyor",
      text: "Süresi dolmuş ya da daha önce kullanılmış. Ayarlarınıza bakın: eski adres duruyorsa yeniden başlayıp iki bağlantıyı da bir saat içinde açın.",
      action: "Ayarlar",
    },
  },
};

const icons: Record<Outcome, LucideIcon> = {
  activated: CircleCheck,
  link_expired: MailWarning,
  email_half: MailCheck,
  email_changed: CircleCheck,
  email_link_expired: MailWarning,
};

/** Opened from an e-mail: says what the link did and what comes next. */
export function ConfirmLink() {
  const { language } = useLanguage();
  const c = copy[language];
  const [result, setResult] = useState<ConfirmResult | null>(null);
  const request = useRef<Promise<ConfirmResult>>(null);

  useEffect(() => {
    let shown = true;
    if (!request.current) {
      const { search, hash } = window.location;
      // A link works once and must not stay in the history of the browser.
      window.history.replaceState(null, "", window.location.pathname);
      request.current = confirmLink({ search, hash });
    }
    void request.current.then((answer) => {
      if (shown) setResult(answer);
    });
    return () => {
      shown = false;
    };
  }, []);

  const texts = result && c[result.outcome];
  const forLogin =
    result?.outcome === "activated" || result?.outcome === "link_expired";
  return (
    <Page width="narrow" busy={!result}>
      <div role="status">
        {result && texts ? (
          <EmptyState
            level={1}
            icon={icons[result.outcome]}
            title={texts.title}
            action={
              <ButtonLink
                tone="primary"
                href={
                  forLogin
                    ? `/login?next=${encodeURIComponent(result.next)}`
                    : result.next
                }
              >
                {texts.action}
              </ButtonLink>
            }
          >
            {texts.text}
          </EmptyState>
        ) : (
          <EmptyState level={1} icon={LoaderCircle} title={c.wait} />
        )}
      </div>
    </Page>
  );
}
