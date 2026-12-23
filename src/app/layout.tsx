import type { Metadata, Viewport } from "next";
import { Source_Sans_3 } from "next/font/google";
import { INSTALL_BOOTSTRAP } from "@/lib/install-capture";
import { LIVE_BOOTSTRAP } from "@/lib/opening";
import { themeBootstrap } from "@/lib/theme";
import { RegisterSW } from "@/components/RegisterSW";
import "./globals.css";

const sourceSans = Source_Sans_3({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-source-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Magkano",
  description: "Log what you spend, see where it goes.",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  appleWebApp: { capable: true, title: "Magkano", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f8f8f8",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sourceSans.variable} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_BOOTSTRAP }} />
        <script dangerouslySetInnerHTML={{ __html: LIVE_BOOTSTRAP }} />
      </head>
      <body>
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
