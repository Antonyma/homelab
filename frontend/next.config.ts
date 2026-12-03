import type { NextConfig } from "next";
import pkg from "./package.json";

// In dev the frontend is served by `next dev`; FastAPI remains the only API
// server, so proxy /api/* to it. In the static export there is no server: the
// browser talks to the same origin that serves web/ and no rewrite is emitted.
const isDev = process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },
  ...(isDev
    ? {
        async rewrites() {
          return [{ source: "/api/:path*", destination: "http://127.0.0.1:8000/api/:path*" }];
        },
      }
    : {}),
};

export default nextConfig;
