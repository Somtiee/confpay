import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MotionProvider } from "@/components/motion/motion-provider";
import { themeScript } from "@/components/theme/theme";
import { clientEnv, hasLogo } from "@/env/client";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(clientEnv.NEXT_PUBLIC_SITE_URL),
  title: { default: "CONFPAY: confidential payroll", template: "%s | CONFPAY" },
  description:
    "Pay employees and contractors on BNB Chain without publishing what anyone earns. Confidential payroll, intelligent payouts.",
  icons: hasLogo
    ? [
        { url: "/brand/confpay-light.webp", media: "(prefers-color-scheme: light)" },
        { url: "/brand/confpay-dark.webp", media: "(prefers-color-scheme: dark)" },
      ]
    : // An empty icon stops browsers requesting /favicon.ico, which does not exist.
      "data:,",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf8" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0c0f" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The theme script sets data-theme before React loads, so the attribute may differ.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <noscript>
          <style>{"[data-reveal]{opacity:1!important;transform:none!important}"}</style>
        </noscript>
      </head>
      <body>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
