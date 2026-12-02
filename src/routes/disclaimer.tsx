import { createFileRoute } from "@tanstack/react-router";
import { LegalDoc, type LegalSection } from "@/components/legal-doc";
import { SITE } from "@/config/site";
import { breadcrumbSchema, jsonLdScript } from "@/lib/seo";

export const Route = createFileRoute("/disclaimer")({
  head: () => ({
    meta: [
      { title: "Disclaimer – Haryanvi Desi Ghee" },
      { name: "description", content: "Disclaimer for the Haryanvi Desi Ghee website: health and nutrition information, prices, external links and advertising." },
      { property: "og:url", content: `${SITE.url}/disclaimer` },
    ],
    links: [{ rel: "canonical", href: `${SITE.url}/disclaimer` }],
    scripts: [jsonLdScript({ "@context": "https://schema.org", "@graph": [breadcrumbSchema([{ name: "Disclaimer", path: "/disclaimer" }])] })],
  }),
  component: () => <LegalDoc title="Disclaimer" updated={UPDATED} sections={SECTIONS} />,
});

const UPDATED = "2 December 2026";

const SECTIONS: LegalSection[] = [
  {
    id: "general",
    title: "1. General Information",
    body: (
      <p>
        The information on the {SITE.brand} website, including our blog posts and FAQs, is for general information only. We try to keep it accurate and up to date, but we make no guarantee that it is complete or free of errors.
      </p>
    ),
  },
  {
    id: "health",
    title: "2. Health and Nutrition",
    body: (
      <>
        <p>
          Articles about the benefits and uses of desi ghee and mustard oil share traditional knowledge and general nutrition information. They are not medical advice and are not meant to diagnose, treat, cure or prevent any disease.
        </p>
        <p>
          Ghee and cooking oils are fats, so please eat them in moderation. If you are pregnant, have heart disease, high cholesterol, diabetes, an allergy or any other health condition, or want to use oil on a baby's skin, talk to your doctor before making changes to your diet or routine.
        </p>
      </>
    ),
  },
  {
    id: "prices",
    title: "3. Prices and Market Information",
    body: (
      <p>
        Prices mentioned in our blog posts, including general market prices, are a guide only and can change. The price of our own products is confirmed with you on WhatsApp before you pay. See our <a href="/terms">Terms & Conditions</a>.
      </p>
    ),
  },
  {
    id: "external-links",
    title: "4. External Links",
    body: <p>Our website may link to other websites. We do not control those websites and are not responsible for their content or privacy practices.</p>,
  },
  {
    id: "advertising",
    title: "5. Advertising",
    body: (
      <p>
        Our website shows ads served by Google AdSense. We do not choose the individual ads and do not endorse the products or services they promote. Read how ads use cookies in our <a href="/privacy-policy#advertising">Privacy Policy</a>.
      </p>
    ),
  },
  {
    id: "contact",
    title: "6. Contact Us",
    body: (
      <p>
        If you find a mistake on our website, please let us know on WhatsApp at {SITE.phone}
        {SITE.email ? ` or by email at ${SITE.email}` : ""}.
      </p>
    ),
  },
];
