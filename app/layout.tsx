import type { Metadata } from "next";
import { Barlow, Public_Sans } from "next/font/google";
import "./globals.css";
import EnTete from "@/components/EnTete";
import MasquerSurPlanning from "@/components/MasquerSurPlanning";

const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public-sans" });
const barlow = Barlow({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-barlow" });

export const metadata: Metadata = {
  title: "Formations — FFSS 41",
  description: "Gestion des formations de la FFSS 41",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${publicSans.variable} ${barlow.variable}`}>
      <body>
        <MasquerSurPlanning>
          <EnTete />
        </MasquerSurPlanning>
        <div className="pb-8">{children}</div>
      </body>
    </html>
  );
}
