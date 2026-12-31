import { Mail, MapPin, Phone } from "lucide-react";
import type { ReactNode } from "react";
import { Tags } from "../../../components/ui/Card";
import { Photo } from "../../../components/ui/Photo";
import type { Language } from "../../../lib/languages";
import type { CvContact, CvContent, CvWork } from "./cvContent";
import styles from "./cvSheet.module.css";

/** A CV as a page. The PDF of it is drawn in cvPdf.ts. */
export function CvSheet({
  content,
  language,
}: {
  content: CvContent;
  language: Language;
}) {
  const { about, documents, details, languages, choices } = content;
  return (
    <article className={styles.sheet} lang={language}>
      <header className={styles.head} data-on-dark>
        {content.photo ? (
          <Photo
            link={content.photo}
            size="medium"
            className={styles.portrait}
          />
        ) : null}
        <div>
          <h1>{content.name}</h1>
          <p>{content.position}</p>
          <Contacts contacts={content.contacts} />
        </div>
      </header>
      <div className={styles.body}>
        <div className={styles.main}>
          {about.text ? (
            <Part title={about.title}>
              <p className={styles.text}>{about.text}</p>
            </Part>
          ) : null}
          {content.work.map(({ title, duration, places }) => (
            <Part key={title} title={title} aside={duration}>
              {places.map((work) => (
                <Work key={work.id} work={work} />
              ))}
            </Part>
          ))}
          {documents.items.length ? (
            <Part title={documents.title}>
              <ul className={styles.documents}>
                {documents.items.map(({ name, validity }, index) => (
                  <li key={index}>
                    <span>{name}</span>
                    <span>{validity}</span>
                  </li>
                ))}
              </ul>
            </Part>
          ) : null}
        </div>
        <div className={styles.side}>
          {[details, languages].map(({ title, items }) =>
            items.length ? (
              <Part key={title} title={title}>
                <dl className={styles.details}>
                  {items.map(({ label, value }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </Part>
            ) : null,
          )}
          {choices.length ? <Tags groups={choices} /> : null}
        </div>
      </div>
    </article>
  );
}

function Part({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section>
      <div className={styles.title}>
        <h2>{title}</h2>
        {aside ? <span>{aside}</span> : null}
      </div>
      {children}
    </section>
  );
}

function Work({ work }: { work: CvWork }) {
  return (
    <div className={styles.work}>
      <div className={styles.workHead}>
        <div>
          <h3>{work.name}</h3>
          <p>{work.position}</p>
          <p>{work.time}</p>
          <p>{work.details}</p>
        </div>
        {work.photo ? <Photo link={work.photo} size="medium" lazy /> : null}
      </div>
      {work.duties ? <p className={styles.text}>{work.duties}</p> : null}
      {work.references.map(({ name, role, contacts }, index) => (
        <div key={index} className={styles.reference}>
          <p>
            {work.reference}: <strong>{name}</strong>
            {role ? `, ${role}` : null}
          </p>
          <Contacts contacts={contacts} />
        </div>
      ))}
      {work.onRequest ? (
        <p className={styles.reference}>{work.onRequest}</p>
      ) : null}
    </div>
  );
}

const icons = { phone: Phone, email: Mail, place: MapPin };

function Contacts({ contacts }: { contacts: CvContact[] }) {
  if (!contacts.length) return null;
  return (
    <ul className={styles.contacts}>
      {contacts.map(({ kind, text, href }) => {
        const Icon = icons[kind];
        return (
          <li key={kind}>
            <Icon aria-hidden />
            {href ? <a href={href}>{text}</a> : <span>{text}</span>}
          </li>
        );
      })}
    </ul>
  );
}
