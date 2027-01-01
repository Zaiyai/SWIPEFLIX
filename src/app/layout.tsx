import { ThemeProvider } from "@/theme/ThemeProvider";
import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const bebasNeue = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bebas-neue",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SwipeFlix – Match & Watch",
  description: "Swipe movies together with friends. When everyone swipes right, it's a match!",
  icons: {
    icon: [
    {
        url: "/logo/Favicon 16x16.png",
        sizes: "16x16",
        type: "image/png",
      },
      {
        url: "/logo/Favicon 32x32.png",
        sizes: "32x32",
        type: "image/png",
      },
      {
        url: "/logo/Favicon 48x48.png",
        sizes: "48x48",
        type: "image/png",
      },
    ]
  },
};

export const viewport: Viewport = {
  themeColor: "#121414",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${bebasNeue.variable} ${spaceGrotesk.variable} ${inter.variable}`}
    >
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
        />
      </head>
      <body className="bg-surface min-h-screen font-inter antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
