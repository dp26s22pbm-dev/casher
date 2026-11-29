import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Casher", description: "Goals with real stakes." };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
