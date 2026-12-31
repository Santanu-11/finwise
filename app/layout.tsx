import "@/styles/globals.css";
import Navbar from "./components/Navbar";
import Providers from "./providers";
import { themeScript } from "@/lib/theme";

export const metadata = {
  title: "FinWise – AI Personal Finance Coach",
  description: "Track, analyze, and optimize spending with Gemini AI",
  icons: { icon: "/favicon.ico" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="bg-canvas font-sans text-body antialiased">
        <Providers>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <div className="w-full flex-1">{children}</div>
            <footer className="px-4 pb-28 pt-10 text-center text-sm text-muted lg:pb-10">
              © {new Date().getFullYear()} FinWise. All rights reserved.
            </footer>
          </div>
        </Providers>
      </body>
    </html>
  );
}
