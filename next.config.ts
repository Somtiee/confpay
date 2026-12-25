import { existsSync } from "node:fs";
import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const hasLogo = ["light", "dark"].every((theme) =>
  existsSync(`./public/brand/confpay-${theme}.webp`),
);

const nextConfig: NextConfig = {
  typedRoutes: true,
  poweredByHeader: false,
  // Read by src/env/client.ts. The logo falls back to text until both files are in place.
  env: { NEXT_PUBLIC_HAS_LOGO: hasLogo ? "1" : "" },
  headers: async () => [{ source: "/(.*)", headers: securityHeaders }],
  redirects: async () => [{ source: "/features", destination: "/product", permanent: true }],
};

export default nextConfig;
