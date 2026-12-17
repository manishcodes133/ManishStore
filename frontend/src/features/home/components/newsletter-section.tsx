import { NewsletterForm } from "@/features/newsletter/newsletter-form";

export function NewsletterSection() {
  return (
    <section aria-labelledby="newsletter-title" className="pb-18 lg:pb-28">
      <div className="container-page">
        <div className="relative overflow-hidden rounded-[1.75rem] bg-inverse px-6 py-14 text-white md:px-14 lg:py-20">
          <div aria-hidden className="pointer-events-none absolute -top-40 -left-24 size-[460px] rounded-full bg-signal/25 blur-[120px]" />
          <div className="relative flex flex-col gap-10 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl">
              <p className="eyebrow mb-4 text-signal">Newsletter</p>
              <h2 id="newsletter-title" className="font-display text-display-lg font-semibold text-balance">
                New arrivals, first.
              </h2>
              <p className="mt-4 text-white/65">One short email when something new lands. No spam, unsubscribe anytime.</p>
            </div>
            <NewsletterForm />
          </div>
        </div>
      </div>
    </section>
  );
}
