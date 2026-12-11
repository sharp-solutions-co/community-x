import type { Metadata } from "next";
import {
  Instrument_Sans,
  Plus_Jakarta_Sans,
  Spline_Sans_Mono,
} from "next/font/google";
import { Suspense } from "react";
import {
  AppShellMobileBottom,
  AppShellMobileTop,
  AppShellSidebar,
} from "@/components/app-shell";
import { ComposerProvider } from "@/components/composer-provider";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: ["600", "700"],
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const splineSansMono = Spline_Sans_Mono({
  variable: "--font-spline-mono",
  subsets: ["latin"],
  weight: ["500"],
});

export const metadata: Metadata = {
  title: {
    default: "Community X",
    template: "%s · Community X",
  },
  description:
    "Community portal for families, jobs, events, matrimonial listings, and local updates.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${instrumentSans.variable} ${plusJakartaSans.variable} ${splineSansMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-background text-foreground has-[nav[aria-label='Mobile\ navigation']]:pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:has-[nav[aria-label='Mobile\ navigation']]:pb-0">
        <Providers>
          <ComposerProvider>
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
            >
              Skip to main content
            </a>

            <Suspense
              fallback={
                <header
                  className="h-14 border-b border-border bg-card lg:hidden"
                  aria-hidden
                />
              }
            >
              <AppShellMobileTop />
            </Suspense>

            <div className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-6 lg:px-5">
              <Suspense
                fallback={
                  <aside
                    aria-hidden
                    className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh lg:border-r lg:border-border lg:py-6 lg:pr-4"
                  />
                }
              >
                <AppShellSidebar />
              </Suspense>

              <main id="main-content" className="flex min-w-0 flex-1 flex-col">
                {children}
              </main>
            </div>

            <Suspense fallback={null}>
              <AppShellMobileBottom />
            </Suspense>

            <Toaster />
          </ComposerProvider>
        </Providers>
      </body>
    </html>
  );
}
