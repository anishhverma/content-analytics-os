import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { QueryProvider } from "@/lib/query-provider";
import { ThemeProvider } from "@/lib/theme-provider";
import { DashboardLayout } from "@/components/DashboardLayout";

import "@/app/globals.css";

export const metadata: Metadata = {
  title: {
    default: "Content Analytics OS",
    template: "%s · Content Analytics OS",
  },
  description:
    "Unified analytics for content teams — YouTube, Instagram, and beyond. Cross-platform insights, AI-assisted analysis, and a single source of truth for performance.",
  applicationName: "Content Analytics OS",
  authors: [{ name: "Content Analytics OS" }],
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        <ThemeProvider>
          <QueryProvider>
            <DashboardLayout>{children}</DashboardLayout>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
