import "./globals.css";
import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import AtmStage from "@/components/atm/AtmStage";
import BackgroundAudio from "@/components/BackgroundAudio";

const atm = localFont({ src: "./fonts/ShareTechMono.ttf", variable: "--font-atm", display: "swap" });

export const metadata: Metadata = { title: "Casher", description: "Goals with real stakes." };
export const viewport: Viewport = { themeColor: "#0b0a14", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={atm.variable}>
      <body>
        <AtmStage>{children}</AtmStage>
        <BackgroundAudio />
      </body>
    </html>
  );
}
