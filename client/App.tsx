import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { GuideProvider } from "@/components/tv/GuideProvider";
import Favorites from "./pages/Favorites";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import Now from "./pages/Now";
import Watch from "./pages/Watch";

// Only fetched by visitors who open the room; it carries the live connection.
const WatchTogether = lazy(() => import("./pages/WatchTogether"));

/** Addresses from earlier versions of the site, so old links still open something. */
const MOVED = {
  "/browse/movies": "/now/movies",
  "/browse/premium": "/now/movies",
  "/browse/us-tv": "/now/shows",
  "/browse/arabic": "/now/arabic",
  "/browse/style-reality": "/now/reality",
  "/browse/lifestyle": "/now/reality",
  "/browse/food-home": "/now/food",
  "/browse/discover": "/now/documentaries",
  "/browse/all": "/now",
  "/movies": "/now/movies",
  "/tv-shows": "/now/shows",
  "/talk-shows": "/now/shows",
  "/arabic-content": "/now/arabic",
  "/lifestyle": "/now/reality",
  "/cooking": "/now/food",
  "/documentaries": "/now/documentaries",
  "/live-tv": "/now",
  "/watchlist": "/favorites",
  "/profile": "/favorites",
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function Page({ children }: { children: React.ReactNode }) {
  return <Layout>{children}</Layout>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <GuideProvider>
          <Routes>
            <Route path="/" element={<Page><Index /></Page>} />
            <Route path="/now/:sectionId?" element={<Page><Now /></Page>} />
            <Route path="/watch/:channelId" element={<Page><Watch /></Page>} />
            <Route
              path="/watch-together"
              element={
                <Page>
                  <Suspense fallback={<div className="min-h-[72vh]" />}>
                    <WatchTogether />
                  </Suspense>
                </Page>
              }
            />
            <Route path="/favorites" element={<Page><Favorites /></Page>} />

            {Object.entries(MOVED).map(([from, to]) => (
              <Route key={from} path={from} element={<Navigate to={to} replace />} />
            ))}
            <Route path="*" element={<Page><NotFound /></Page>} />
          </Routes>
        </GuideProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

createRoot(document.getElementById("root")!).render(<App />);
