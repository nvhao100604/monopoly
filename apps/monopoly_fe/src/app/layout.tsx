import type { Metadata, Viewport } from "next";
import { Baloo_2, Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

const fontDisplay = Baloo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
});

const fontSans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: 'Monopoly Online 🎲',
  description: 'Multiplayer Monopoly game — real-time 3D board experience',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      className={`${fontDisplay.variable} ${fontSans.variable} h-dvh w-screen overflow-hidden antialiased`}
    >
      <body className="h-dvh w-screen overflow-hidden flex flex-col bg-[#0F172A] text-white font-sans selection:bg-amber-500 selection:text-slate-900">
        {children}
      </body>
    </html>
  );
}
