import Link from "next/link";
import { cacheLife } from "next/cache";
import { Logo } from "./logo";
import { primaryNav, site } from "@/lib/site";

export function Footer() {
  return (
    <footer className="bg-inverse text-white dark:border-t dark:border-line">
      <div className="container-page grid gap-12 py-16 md:grid-cols-12 lg:py-20">
        <div className="md:col-span-5">
          <Logo tone="light" />
          <p className="mt-6 max-w-sm text-sm leading-relaxed text-white/60">{site.description}</p>
        </div>

        <nav aria-label="Shop" className="md:col-span-3 md:col-start-7">
          <h2 className="eyebrow mb-5 text-white/40">Shop</h2>
          <ul className="space-y-3 text-sm">
            {primaryNav.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-white/75 transition-colors hover:text-white">{item.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="md:col-span-3">
          <h2 className="eyebrow mb-5 text-white/40">Help</h2>
          <ul className="space-y-3 text-sm text-white/75">
            <li>
              <a href={`mailto:${site.supportEmail}`} className="break-all transition-colors hover:text-white">{site.supportEmail}</a>
            </li>
            <li>Free delivery over ₹{site.freeDeliveryThreshold}</li>
            <li>30-day returns</li>
            <li><Link href="/wishlist" className="transition-colors hover:text-white">Your wishlist</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container-page flex flex-col gap-2 py-6 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© <CopyrightYear /> ManishStore. All rights reserved.</p>
          <p>All prices in Indian rupees (INR).</p>
        </div>
      </div>
    </footer>
  );
}

/** Cached so the static shell can prerender; refreshes daily, which is plenty for a year. */
async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}
