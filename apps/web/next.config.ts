import type { NextConfig } from "next";

/**
 * Next.js 14 configuration.
 *
 * Notes:
 * - `output: "standalone"` produces a self-contained build for Docker prod images.
 * - Image domains include the CDNs we'll be serving thumbnails from.
 *   (YouTube: i.ytimg.com / yt3.ggpht.com; Instagram: scontent-*.cdninstagram.com.)
 * - We turn off the dev `x-powered-by` header for a tiny security win.
 * - Strict mode catches double-render issues early in dev.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: "standalone",

  images: {
    remotePatterns: [
      // YouTube thumbnails
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "yt3.ggpht.com" },
      { protocol: "https", hostname: "yt3.googleusercontent.com" },
      // Instagram CDN (subdomains vary by region/datacenter)
      { protocol: "https", hostname: "*.cdninstagram.com" },
      { protocol: "https", hostname: "*.fbcdn.net" },
      // Supabase Storage (avatars, brand logos)
      { protocol: "https", hostname: "*.supabase.co" },
    ],
  },

  // Forwards traffic from /api/* on the web origin to the FastAPI service.
  // In dev this lets the browser hit the API without dealing with CORS.
  // In prod, Vercel + Railway use different origins, so we'll rely on CORS there.
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
    return [
      {
        source: "/api/proxy/:path*",
        destination: `${apiUrl}/:path*`,
      },
    ];
  },

  // Type-check is run separately in CI so we don't slow down `next build`.
  // Same for ESLint.
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
};

export default nextConfig;
