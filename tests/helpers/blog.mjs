import { loadModule } from "./loadModule.mjs";

const { emptyBlogText } = loadModule("app/lib/blog.ts");

/** The words of an article; the Turkish ones leave out what can be left out. */
export const articleTexts = {
  en: {
    ...emptyBlogText(),
    title: "Your first night watch",
    description: "Where to begin.",
    imageAlt: "A white motor yacht",
    takeaway: "Say clearly what you can do.",
    sections: [
      {
        id: "choose-a-role",
        title: "Choose a role",
        paragraphs: ["Every department works differently.", "Ask around."],
        bullets: ["Deck", "Interior"],
      },
    ],
    checklist: ["My CV is up to date."],
    ctaTitle: "Begin with your profile",
    ctaDescription: "Everything in one place.",
    ctaLabel: "Open my profile",
    ctaHref: "/profile",
    seoTitle: "How to keep your first night watch | BlueDeck Blog",
    seoDescription: "The first steps.",
  },
  tr: {
    ...emptyBlogText(),
    title: "İlk gece vardiyanız </script>",
    description: "Nereden başlamalı?",
    imageAlt: "Beyaz bir motor yat",
    sections: [
      {
        id: "rol-secin",
        title: "Bir rol seçin",
        paragraphs: ["Her bölüm farklı çalışır."],
        bullets: [],
      },
    ],
    checklist: ["CV’m güncel."],
  },
};

/** An article with everything it needs. */
export const articleDocument = (change = {}) =>
  structuredClone({
    slug: "first-night-watch",
    categoryId: "yacht-management",
    coverImage: "/media/guides/yacht-cruising-v1.webp",
    author: "BlueDeck Blog",
    content: articleTexts,
    ...change,
  });
