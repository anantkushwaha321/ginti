import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Noto_Sans_Devanagari, Poppins } from "next/font/google";
import "./globals.css";
import { GinTiProvider } from "@/components/GinTiProvider";
import { AppShell } from "@/components/AppShell";
import { LiveUpdateBanner } from "@/components/LiveUpdateBanner";

const poppins = Poppins({
  subsets: ["latin"],
  variable: "--font-poppins",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "GinTi — Daily Entry & Monthly Billing",
  description:
    "1-tap daily delivery & attendance tracker with automatic monthly bills, QR payment links, WhatsApp reminders, and Hindi/English support.",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "GinTi — Daily Entry & Monthly Billing",
    description: "One-tap daily delivery and attendance register with automatic monthly billing.",
    images: [{ url: "/brand/icon-512.png", width: 512, height: 512, alt: "GinTi Brand Icon" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#E8552D",
};

const themeScript = `(function(){try{var t=localStorage.getItem('ginti_theme');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t;}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${poppins.variable} ${devanagari.variable} ${jetbrains.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans min-h-screen">
        <GinTiProvider>
          <AppShell>{children}</AppShell>
          <LiveUpdateBanner />
        </GinTiProvider>
      </body>
    </html>
  );
}
