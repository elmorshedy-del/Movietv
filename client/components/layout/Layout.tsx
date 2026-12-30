import { ReactNode, useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const arrivedBy = useNavigationType();
  // A page she opens starts at its top; Back returns to where she was.
  useLayoutEffect(() => {
    if (arrivedBy === "PUSH") window.scrollTo(0, 0);
  }, [pathname, arrivedBy]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0d090a]">
      <Header />
      <main className="flex-1">{children}</main>
      <Footer starry={pathname === "/"} />
    </div>
  );
}
