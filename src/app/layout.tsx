import type { Metadata } from "next";
import { Bricolage_Grotesque, Inter, Cormorant_Garamond } from "next/font/google";
import localFont from "next/font/local";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
// Validates required env vars at server startup — fails fast with a clear message.
import "@/lib/env";

// ── Brand type system (global) ───────────────────────────────────────────────
// Display / headings: Bricolage Grotesque — characterful, contemporary, "designed"
// (deliberately NOT a generic serif). Body / UI: Inter. Serif: Cormorant, reserved
// for the logotype only. Loaded once so the whole surface inherits the identity.
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant",
  display: "swap",
  weight: ["400", "500", "600"],
});
// The logotype face — Ariata Display Black (self-hosted).
const ariata = localFont({
  src: "./fonts/AriataDisplayBlack.woff2",
  variable: "--font-ariata",
  display: "swap",
  weight: "900",
});

export const metadata: Metadata = {
  title: "Skapa — Built to create.",
  description:
    "AI-powered social media content. Strategy, creation, scheduling and publishing — handled end-to-end for your brand.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider
      signInUrl="/login"
      signUpUrl="/"
      afterSignOutUrl="/"
    >
      <html lang="en" className={`${bricolage.variable} ${inter.variable} ${cormorant.variable} ${ariata.variable}`} suppressHydrationWarning>
        <body className="antialiased">{children}</body>
      </html>
    </ClerkProvider>
  );
}
