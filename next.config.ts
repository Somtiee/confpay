import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
];

const nextConfig: NextConfig = {
  typedRoutes: true,
  poweredByHeader: false,
  headers: async () => [{ source: "/(.*)", headers: securityHeaders }],
  redirects: async () => [
    // From when accounts had a password.
    ...["/register", "/forgot-password", "/reset-password", "/confirm-email"].map((source) => ({
      source,
      destination: "/sign-in",
      permanent: false,
    })),
    { source: "/features", destination: "/product", permanent: true },
    { source: "/app/employer", destination: "/app/employer/overview", permanent: false },
    { source: "/app/employee", destination: "/app/employee/overview", permanent: false },
  ],
};

export default nextConfig;
