import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata = {
  title: "UniEvent – University Event Management System",
  description: "Discover and register for UMT university events",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col antialiased">
        <Navbar />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10">{children}</main>
        <footer className="border-t border-slate-200/70 py-6 text-center text-xs text-slate-500">
          © 2026 UniEvent · University of Management and Technology · Advance Database Systems Lab
        </footer>
      </body>
    </html>
  );
}
