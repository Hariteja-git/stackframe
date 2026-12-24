import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { shadcn } from "@clerk/ui/themes";
import { Providers } from "@/components/providers";
import { ClerkSessionBridge } from "@/lib/auth/clerk-bridge";
import { DevSessionProvider } from "@/lib/auth/dev-provider";
import { UnconfiguredSessionProvider } from "@/lib/auth/unconfigured-provider";
import { AUTH_MODE, publicEnv } from "@/lib/env";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
});
const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.appUrl),
  title: { default: "Stackframe — where software takes shape", template: "%s · Stackframe" },
  description:
    "A collaborative canvas for software architecture. Map services, databases, APIs and queues, discuss them in place, and keep the decisions behind them.",
};

export const viewport: Viewport = {
  themeColor: "#f5f6f8",
};

// Clerk's shadcn theme reads the same CSS variables as the rest of the UI (globals.css).
// It fills fields with --input, which is a border colour here, so fields use the surface colour.
const clerkAppearance = {
  theme: shadcn,
  variables: { fontFamily: "var(--font-plex-sans)", colorInput: "var(--surface)" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const content = <Providers>{children}</Providers>;
  return (
    <html lang="en" className={`${bricolage.variable} ${plexSans.variable} ${plexMono.variable} h-full`}>
      <body className="min-h-full">
        {AUTH_MODE === "dev" ? (
          <DevSessionProvider>{content}</DevSessionProvider>
        ) : !publicEnv.clerkPublishableKey ? (
          <UnconfiguredSessionProvider>{content}</UnconfiguredSessionProvider>
        ) : (
          <ClerkProvider appearance={clerkAppearance} publishableKey={publicEnv.clerkPublishableKey}>
            <ClerkSessionBridge>{content}</ClerkSessionBridge>
          </ClerkProvider>
        )}
      </body>
    </html>
  );
}
