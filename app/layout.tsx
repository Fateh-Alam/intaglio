import type { Metadata } from "next";
import localFont from "next/font/local";
import { SerwistProvider } from "@serwist/turbopack/react";
import {
  Bebas_Neue,
  Geist_Mono,
  IBM_Plex_Mono,
  Instrument_Serif,
  Inter,
  Newsreader,
  Playfair_Display,
} from "next/font/google";
import { BRAND } from "./lib/brand";
import { ColophonNote } from "./components/ColophonNote";
import MobileFileSave from "./components/MobileFileSave";
import SerwistUpdatePrompt from "./components/SerwistUpdatePrompt";
import "./globals.css";

const edgeprint = localFont({
  src: "./fonts/Edgeprint.woff2",
  weight: "400",
  variable: "--font-edgeprint",
  display: "swap",
});

// Newsreader is retained for the personal First Light keepsake.
const brandSerif = Newsreader({
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--font-brand-serif",
  subsets: ["latin"],
});

const brandSans = localFont({
  src: "./fonts/SchibstedGrotesk.woff2",
  weight: "400 900",
  variable: "--font-brand-sans",
});

const brandMono = IBM_Plex_Mono({
  weight: ["400", "500"],
  variable: "--font-brand-mono",
  subsets: ["latin"],
});

// Kept for existing text-overlay presets.
const bebasNeue = Bebas_Neue({
  weight: "400",
  variable: "--font-bebas",
  subsets: ["latin"],
});

// Caption typefaces offered for titles on photos (saved title documents
// reference them by name). They are not part of the Silvergrain brand.
const captionSerif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-caption-serif",
  subsets: ["latin"],
});

const captionMono = Geist_Mono({
  variable: "--font-caption-mono",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Editorial serif for text-overlay presets.
const playfairDisplay = Playfair_Display({
  weight: ["400", "700"],
  variable: "--font-playfair",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.domain),
  title: "Silvergrain — The Precision Darkroom",
  description: BRAND.shortDescription,
  keywords: [
    "digital darkroom",
    "photo editing",
    "photography workflow",
    "local-first editor",
    "look recipes",
    "photo archive",
    "film emulation",
    "browser photo editor",
    "privacy-first photography",
  ],
  authors: [{ name: BRAND.author }],
  icons: { apple: [{ url: "/apple-touch-icon.png?brand=edgeprint-silver", sizes: "180x180", type: "image/png" }] },
  creator: BRAND.author,
  publisher: BRAND.author,
  openGraph: {
    title: "Silvergrain — The Precision Darkroom",
    description: BRAND.shortDescription,
    url: BRAND.domain,
    siteName: BRAND.name,
    type: "website",
    images: [
      {
        url: "/og-image.png?brand=edgeprint-silver",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "Silvergrain — The Precision Darkroom",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Silvergrain — The Precision Darkroom",
    description: BRAND.shortDescription,
    images: ["/og-image.png?brand=edgeprint-silver"],
  },
  robots: {
    index: true,
    follow: true,
  },
  other: {
    colophon: "/humans.txt",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0b0b0c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${edgeprint.variable} ${brandSerif.variable} ${brandSans.variable} ${brandMono.variable}`}
      data-etch-desktop={process.env.NEXT_PUBLIC_ETCH_TARGET === "desktop" ? "" : undefined}>
      <body id="top"
        className={`${bebasNeue.variable} ${inter.variable} ${playfairDisplay.variable} ${captionSerif.variable} ${captionMono.variable} antialiased`}
      >
        <SerwistProvider
          swUrl="/etch-sw.js"
          // The desktop app ships its files locally, so it needs no service worker.
          register={process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ETCH_TARGET !== "desktop"}
          cacheOnNavigation
          reloadOnOnline={false}
        >
          <SerwistUpdatePrompt />
          <MobileFileSave />
          <ColophonNote />
          {children}
        </SerwistProvider>
      </body>
    </html>
  );
}
