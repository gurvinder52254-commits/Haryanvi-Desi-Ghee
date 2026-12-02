import type { ReactNode } from "react";
import { PageShell } from "@/components/site-layout";

export type LegalSection = { id: string; title: string; body: ReactNode };

// Shared layout for legal pages (same look as the Privacy Policy page):
// "On this page" list on large screens, sections in a card.
export function LegalDoc({ title, updated, sections }: { title: string; updated: string; sections: LegalSection[] }) {
  return (
    <PageShell eyebrow="Legal" title={title} subtitle={`Last updated: ${updated}`}>
      <section className="px-5 py-16 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[260px_1fr] lg:gap-14">
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-28 rounded-2xl border border-border bg-card p-6">
              <p className="text-sm font-semibold uppercase tracking-widest text-earth">On this page</p>
              <ul className="mt-4 space-y-2 text-sm">
                {sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="text-muted-foreground hover:text-primary">{s.title}</a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
          <div className="min-w-0 rounded-2xl bg-card p-6 shadow-warm sm:p-10">
            <div className="space-y-12 break-words text-base leading-relaxed text-foreground/85 sm:text-lg [&_a]:font-semibold [&_a]:text-primary [&_a]:underline [&_a]:decoration-gold [&_a]:underline-offset-4 [&_li]:marker:text-gold [&_p+p]:mt-4 [&_strong]:text-foreground [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6 [&_ul+p]:mt-4">
              {sections.map((s) => (
                <section key={s.id} id={s.id} className="scroll-mt-28">
                  <h2 className="mb-4 font-display text-3xl font-bold text-primary">{s.title}</h2>
                  {s.body}
                </section>
              ))}
            </div>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
