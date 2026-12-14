import type { Metadata } from "next";
import "./globals.css";
import "../components/sections/envelope.css";
import PetalCanvas from "@/components/ui/PetalCanvas";
import { Analytics } from "@vercel/analytics/next"

/**
 * Normalizes a candidate site URL from environment variables into a valid URL string.
 */
function normalizeSiteUrl(rawUrl: string | undefined): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }

  // Vercel host env vars omit the scheme; default non-local hosts to https.
  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(trimmed)
      ? `http://${trimmed}`
      : `https://${trimmed}`;

  try {
    return new URL(withProtocol).toString();
  } catch {
    return null;
  }
}

/**
 * Resolves the canonical base URL for social metadata across local and Vercel environments.
 */
function resolveSiteUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeSiteUrl(candidate);
    if (normalized) {
      return normalized;
    }
  }

  return "http://localhost:3000";
}

const siteUrl = resolveSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Sandrine & Alain Duclot — Mariage le 23 Janvier 2027",
  description:
    "Rejoignez-nous pour célébrer l'union sacrée de Sandrine et Alain Duclot à Bafoussam, Cameroun. Invitation digitale interactive pour notre mariage religieux le 23 janvier 2027.",
  keywords: ["mariage", "Sandrine", "Alain", "Duclot", "Bafoussam", "Cameroun", "invitation"],
  openGraph: {
    title: "Les Gardiens d'une Promesse — Sandrine & Alain Duclot",
    description: "Invitation au mariage religieux de Sandrine & Alain Duclot · 23 Janvier 2027 · Bafoussam, Cameroun",
    url: "/",
    siteName: "Mariage Sandrine & Alain Duclot",
    locale: "fr_FR",
    type: "website",
    images: [
      {
        url: "/preview.jpeg",
        width: 1200,
        height: 800,
        alt: "Invitation au mariage de Sandrine & Alain Duclot — 23 Janvier 2027",
        type: "image/jpeg",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Les Gardiens d'une Promesse — Sandrine & Alain Duclot",
    description: "Invitation au mariage religieux de Sandrine & Alain Duclot · 23 Janvier 2027 · Bafoussam, Cameroun",
    images: ["/preview.jpeg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-background text-on-surface antialiased">
        <PetalCanvas />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
