import type { NextConfig } from "next";

// Product images uploaded in the admin dashboard are served by the API, so next/image must be allowed to load them.
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ? new URL(process.env.NEXT_PUBLIC_API_BASE_URL) : null;

// Serves the API under the storefront's own address, so the browser treats its cookies as first-party.
const proxyPath = process.env.NEXT_PUBLIC_API_PROXY_PATH;

const nextConfig: NextConfig = {
  async rewrites() {
    if (!apiBase || !proxyPath) return [];
    return [{ source: `${proxyPath}/:path*`, destination: `${apiBase.href.replace(/\/$/, "")}/:path*` }];
  },
  images: {
    remotePatterns: apiBase
      ? [
          {
            protocol: apiBase.protocol.replace(":", "") as "http" | "https",
            hostname: apiBase.hostname,
            port: apiBase.port,
            pathname: `${apiBase.pathname.replace(/\/$/, "")}/media/**`,
          },
        ]
      : [],
    // Smaller files for browsers that support them; the original WebP stays as the fallback.
    formats: ["image/avif", "image/webp"],
    // Next refuses to fetch images from loopback addresses; allow it in development, where the API runs on localhost.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
