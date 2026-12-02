import { createFileRoute } from "@tanstack/react-router";
import { LegalDoc, type LegalSection } from "@/components/legal-doc";
import { DELIVERY, FIRST_ORDER_DISCOUNT, SITE } from "@/config/site";
import { breadcrumbSchema, jsonLdScript } from "@/lib/seo";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms & Conditions – Haryanvi Desi Ghee" },
      { name: "description", content: "Terms and conditions for using the Haryanvi Desi Ghee website and ordering desi ghee and cooking oil on WhatsApp: prices, orders, delivery, returns and liability." },
      { property: "og:url", content: `${SITE.url}/terms` },
    ],
    links: [{ rel: "canonical", href: `${SITE.url}/terms` }],
    scripts: [jsonLdScript({ "@context": "https://schema.org", "@graph": [breadcrumbSchema([{ name: "Terms & Conditions", path: "/terms" }])] })],
  }),
  component: () => <LegalDoc title="Terms & Conditions" updated={UPDATED} sections={SECTIONS} />,
});

const UPDATED = "2 December 2026";

const SECTIONS: LegalSection[] = [
  {
    id: "about",
    title: "1. About These Terms",
    body: (
      <p>
        These Terms & Conditions apply to your use of the {SITE.brand} website and to orders you place with us. By using the website or placing an order, you agree to these terms. If you do not agree, please do not use the website.
      </p>
    ),
  },
  {
    id: "products-prices",
    title: "2. Products and Prices",
    body: (
      <ul>
        <li>All prices are in Indian Rupees (₹). The price on the website is a guide; the final price is confirmed with you on WhatsApp before you pay.</li>
        {FIRST_ORDER_DISCOUNT > 0 && <li>The {FIRST_ORDER_DISCOUNT}% first-order discount is for a customer's first order only, one per customer and delivery address. We may refuse the offer if it is misused.</li>}
        <li>Product photos are for illustration. The jar, label or pack you receive may look slightly different.</li>
        <li>We may change prices, products, pack sizes and offers at any time. Changes do not affect an order we have already confirmed.</li>
      </ul>
    ),
  },
  {
    id: "orders",
    title: "3. Orders",
    body: (
      <>
        <p>
          You place an order by sending us a message on WhatsApp, either from the cart on our website or directly. An order is accepted only when we confirm it on WhatsApp. We may decline or cancel an order, for example if a product is out of stock, the delivery address is outside our area or the details look incorrect. If you have already paid for an order we cancel, we refund you in full.
        </p>
        <p>Please give a correct name, phone number and delivery address. We are not responsible for delays caused by wrong or incomplete details.</p>
      </>
    ),
  },
  {
    id: "payment",
    title: "4. Payment",
    body: (
      <p>
        Our website does not take online payments. Payment is arranged with you on WhatsApp or by phone, for example by UPI or bank transfer. We will never ask for your card number, CVV, OTP or UPI PIN.
      </p>
    ),
  },
  {
    id: "delivery",
    title: "5. Delivery",
    body: (
      <p>
        Orders are usually dispatched within {DELIVERY.dispatch}. Delivery times shown on our website are estimates and can change because of courier delays, weather, holidays or other reasons outside our control. See our <a href="/free-delivery">Free Delivery</a> page for details.
      </p>
    ),
  },
  {
    id: "returns",
    title: "6. Damaged Items and Returns",
    body: (
      <>
        <p>
          Because ghee and oil are food products, we cannot take back opened packs. If your order arrives damaged, leaking or wrong, record a short video while opening the parcel and send it to us on WhatsApp within 24 hours of delivery. After checking, we will replace the item or refund you.
        </p>
      </>
    ),
  },
  {
    id: "use-of-website",
    title: "7. Use of the Website",
    body: (
      <ul>
        <li>Do not misuse the website, for example by trying to break into it, sending spam or posting false, abusive or unlawful reviews.</li>
        <li>We may edit or remove reviews and other content that breaks these rules.</li>
        <li>The text, photos, logo and design on this website belong to {SITE.brand} or are used with permission. Please do not copy them without our permission.</li>
        <li>Our website shows ads from Google AdSense. Ads are provided by third parties; we do not endorse the products or services in them.</li>
      </ul>
    ),
  },
  {
    id: "information",
    title: "8. Information on the Website",
    body: (
      <p>
        Our blog posts and FAQs are for general information only and are not medical or nutrition advice. Please read our <a href="/disclaimer">Disclaimer</a>.
      </p>
    ),
  },
  {
    id: "liability",
    title: "9. Limitation of Liability",
    body: (
      <p>
        To the extent allowed by law, our total liability for any order is limited to the amount you paid for that order. We are not liable for indirect losses, or for delays or failures caused by events outside our reasonable control.
      </p>
    ),
  },
  {
    id: "law",
    title: "10. Governing Law",
    body: <p>These terms are governed by the laws of India. Any dispute will be handled by the courts that have jurisdiction over our place of business.</p>,
  },
  {
    id: "changes",
    title: "11. Changes to These Terms",
    body: <p>We may update these terms from time to time. The latest version will always be on this page with the "Last updated" date at the top.</p>,
  },
  {
    id: "contact",
    title: "12. Contact Us",
    body: (
      <ul>
        {SITE.phone && <li>Phone / WhatsApp: <a href={`tel:${SITE.phone.replace(/\s+/g, "")}`}>{SITE.phone}</a></li>}
        {SITE.email && <li>Email: <a href={`mailto:${SITE.email}`}>{SITE.email}</a></li>}
        <li>Address: {SITE.address}</li>
      </ul>
    ),
  },
];
