import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { SITE, type CategoryVisibility, type PriceOverrides } from "@/config/site";
import { ProductPricesContext, getCategoryVisibility, getProductPrices } from "@/lib/product-prices";
import { useAffiliateReferralTracker } from "@/lib/affiliate-client";

const ADSENSE_CLIENT = SITE.adsensePublisherId ? `ca-${SITE.adsensePublisherId}` : "";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  loader: async () => {
    const [overrides, categories] = await Promise.all([getProductPrices(), getCategoryVisibility()]);
    return { overrides, categories };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Haryanvi Desi Ghee" },
      { name: "description", content: "Traditional Haryanvi desi ghee, ordered on WhatsApp." },
      { name: "author", content: "Haryanvi Desi Ghee" },
      // Google Search Console ownership check (this code is meant to be public).
      { name: "google-site-verification", content: "wxGGHhyXeFFpqWcEeD9hQllB-1o6T8yJ_6Ja5KjIe1s" },
      // Google AdSense account check (public code).
      ...(ADSENSE_CLIENT ? [{ name: "google-adsense-account", content: ADSENSE_CLIENT }] : []),
      { property: "og:title", content: "Haryanvi Desi Ghee" },
      { property: "og:description", content: "Traditional Haryanvi desi ghee, ordered on WhatsApp." },
      { property: "og:type", content: "website" },
      // Site name shown by Google and social apps instead of the host name.
      { property: "og:site_name", content: "Haryanvi Desi Ghee" },
      { name: "application-name", content: "Haryanvi Desi Ghee" },
      { name: "apple-mobile-web-app-title", content: "Haryanvi Desi Ghee" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=Mukta:wght@400;500;600;700&display=swap" },
      { rel: "icon", href: `${SITE.url}/favicon.ico`, sizes: "any" },
      { rel: "icon", type: "image/png", sizes: "96x96", href: `${SITE.url}/favicon-96x96.png` },
      { rel: "icon", type: "image/png", sizes: "144x144", href: `${SITE.url}/favicon-144x144.png` },
      { rel: "apple-touch-icon", sizes: "180x180", href: `${SITE.url}/apple-touch-icon.png` },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

// Google Tag Manager container ID.
const GTM_ID = "GTM-5QLCJGNS";

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Google Tag Manager */}
        <script async src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`} />
        <script
          dangerouslySetInnerHTML={{
            __html: `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`,
          }}
        />
        <HeadContent />
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6911551678598459"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const loaded = Route.useLoaderData();
  const [overrides, setOverrides] = useState<PriceOverrides>(() => loaded?.overrides ?? {});
  const [categories, setCategories] = useState<CategoryVisibility>(() => loaded?.categories ?? {});

  useAffiliateReferralTracker();

  useEffect(() => {
    if (loaded?.overrides) setOverrides(loaded.overrides);
    if (loaded?.categories) setCategories(loaded.categories);
  }, [loaded]);

  return (
    <QueryClientProvider client={queryClient}>
      <ProductPricesContext.Provider value={{ overrides, setOverrides, categories, setCategories }}>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </ProductPricesContext.Provider>
    </QueryClientProvider>
  );
}
