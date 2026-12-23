import type { NextConfig } from "next";

const BACKEND_ORIGIN = process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    unoptimized: true,
  },
  async rewrites() {
    // In local dev without Nginx, proxy backend routes to Django
    return [
      { source: "/api/:path*", destination: `${BACKEND_ORIGIN}/api/:path*` },
      { source: "/accounts/:path*", destination: `${BACKEND_ORIGIN}/accounts/:path*` },
      { source: "/admin/:path*", destination: `${BACKEND_ORIGIN}/admin/:path*` },
      { source: "/order/receipt/:path*", destination: `${BACKEND_ORIGIN}/order/receipt/:path*` },
      { source: "/static/:path*", destination: `${BACKEND_ORIGIN}/static/:path*` },
      { source: "/media/:path*", destination: `${BACKEND_ORIGIN}/media/:path*` },
      { source: "/health/", destination: `${BACKEND_ORIGIN}/health/` },
    ];
  },
};

export default nextConfig;
