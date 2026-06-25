/** @type {import('next').NextConfig} */
const nextConfig = {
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
