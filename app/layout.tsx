import type { Metadata } from "next";
import localFont from "next/font/local";
import { SerwistProvider } from "@serwist/turbopack/react";
import { BRAND } from "./lib/brand";
import { ColophonNote } from "./components/ColophonNote";
import MobileFileSave from "./components/MobileFileSave";
import SerwistUpdatePrompt from "./components/SerwistUpdatePrompt";
import "./globals.css";
import "./fonts/newsreader.css";
import "./fonts/editor.css";

const edgeprint = localFont({
  src: "./fonts/Edgeprint.woff2",
  weight: "400",
  variable: "--font-edgeprint",
  display: "swap",
});

const brandSans = localFont({
  src: "./fonts/SchibstedGrotesk.woff2",
  weight: "400 900",
  variable: "--font-brand-sans",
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
    <html lang="en" className={`${edgeprint.variable} ${brandSans.variable}`}
      data-etch-desktop={process.env.NEXT_PUBLIC_ETCH_TARGET === "desktop" ? "" : undefined}>
      <body id="top" className="antialiased">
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
