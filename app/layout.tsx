import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "../public/site-nav.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Paul Rosario",
  icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={inter.variable}>
        {children}
        <script defer src="/site-nav.js" />
      </body>
    </html>
  );
}
