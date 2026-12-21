import type { Metadata } from "next";
import { Inter, Roboto, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import "../public/site-nav.css";

const roboto = Roboto({
  variable: "--font-roboto",
  preload: false,
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
});
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const sourceSerif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Home",
  description: "Strategy, analysis and systems for smarter paid media growth.",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${roboto.variable} ${inter.variable} ${sourceSerif.variable}`}>
        {children}
        <script defer src="/site-nav.js" />
      </body>
    </html>
  );
}
