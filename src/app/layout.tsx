import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import Nav from "@/components/Nav";

const manrope = Manrope({ subsets: ["latin", "cyrillic"] });

export const metadata: Metadata = {
  title: "AI English Learning Personal Analyzer",
  description: "Қазақ тілінде түсіндірілетін ағылшын сабақтары. A1–C2 оқу жолы, нақты прогресс және жеке оқу жоспары.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="kk">
      <body className={`${manrope.className} antialiased min-h-screen`}>
        <AuthProvider>
          <Nav />
          <main id="main-content" className="site-main">{children}</main>
        </AuthProvider>
      </body>
    </html>
  );
}
