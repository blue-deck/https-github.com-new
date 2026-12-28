"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useLanguage } from "../../components/LanguageProvider";
import { PublicPage } from "../../components/site/PublicPage";
import { Card } from "../../components/ui/Card";
import { supportTopics } from "./questions";
import { SupportForm } from "./SupportForm";
import styles from "./support.module.css";

const copy = {
  en: {
    title: "How can we help?",
    intro: "The answers people look for most, and a form to write to us.",
  },
  tr: {
    title: "Nasıl yardımcı olabiliriz?",
    intro: "En çok sorulan soruların yanıtları ve bize yazabileceğiniz form.",
  },
} as const;

/** Short answers first; whoever finds none writes to us right beside them. */
export function SupportPage({ siteKey }: { siteKey: string }) {
  const { language } = useLanguage();
  const c = copy[language];
  return (
    <PublicPage title={c.title} intro={c.intro}>
      <div className={styles.layout}>
        <div className={styles.topics}>
          {supportTopics[language].map((topic) => (
            <Card key={topic.id} title={topic.title}>
              {topic.questions.map(({ question, answer, link }) => (
                <details key={question} className={styles.question}>
                  <summary>
                    {question}
                    <ChevronDown size={18} aria-hidden />
                  </summary>
                  <p>{answer}</p>
                  {link ? <Link href={link.href}>{link.label}</Link> : null}
                </details>
              ))}
            </Card>
          ))}
        </div>
        <div id="write" className={styles.form}>
          <SupportForm siteKey={siteKey} />
        </div>
      </div>
    </PublicPage>
  );
}
