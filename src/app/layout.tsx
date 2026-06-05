import type { Metadata } from "next";
import { Cormorant_Garamond, Inter } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";
// Validates required env vars at server startup — fails fast with a clear message.
import "@/lib/env";

// ── Brand type system (global) ───────────────────────────────────────────────
// Display: Cormorant Garamond. Body / UI: Inter. Loaded once here so the whole
// surface — landing AND the client-facing app shell — inherits the Skapa identity.
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant",
  display: "swap",
  weight: ["300", "400", "500", "600"],
});
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Skapa — Built to create.",
  description:
    "AI-powered social media content agency. Strategy, creation, scheduling and publishing — handled end-to-end for your brand.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html lang="en" className={`${cormorant.variable} ${inter.variable}`} suppressHydrationWarning>
        <body className="antialiased">{children}</body>
      </html>
    </ClerkProvider>
  );
}
