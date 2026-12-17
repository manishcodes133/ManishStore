import type { Metadata, Viewport } from "next";
import { Inter, Inter_Tight } from "next/font/google";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { AppProviders } from "@/components/providers/app-providers";
import { publicConfig } from "@/lib/config";
import { site } from "@/lib/site";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(publicConfig.siteUrl),
  title: { default: `${site.name}: ${site.tagline}`, template: `%s · ${site.name}` },
  description: site.description,
  openGraph: { type: "website", siteName: site.name, locale: "en_IN" },
};

export const viewport: Viewport = {
  // Matches the announcement bar at the top of the page in each theme (--color-inverse).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0b0c0f" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1d22" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${interTight.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets data-theme before first paint; suppressHydrationWarning above lets React keep it. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only z-[70] rounded-pill bg-contrast px-4 py-2 text-sm text-on-contrast focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
          Skip to content
        </a>
        <AppProviders>
          <AnnouncementBar />
          <Navbar />
          <main id="main" className="flex-1">{children}</main>
          <Footer />
        </AppProviders>
      </body>
    </html>
  );
}
