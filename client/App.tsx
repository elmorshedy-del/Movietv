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
import Browse from "./pages/Browse";
import Favorites from "./pages/Favorites";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import Now from "./pages/Now";
import Watch from "./pages/Watch";

// Only fetched by visitors who open the room; it carries the live connection.
const WatchTogether = lazy(() => import("./pages/WatchTogether"));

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
            <Route path="/browse/:sectionId" element={<Page><Browse /></Page>} />
            <Route path="/now" element={<Page><Now /></Page>} />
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

            {/* Compatibility redirects from the Builder prototype. */}
            <Route path="/movies" element={<Navigate to="/browse/movies" replace />} />
            <Route path="/tv-shows" element={<Navigate to="/browse/us-tv" replace />} />
            <Route path="/live-tv" element={<Navigate to="/browse/all" replace />} />
            <Route path="/lifestyle" element={<Navigate to="/browse/lifestyle" replace />} />
            <Route path="/cooking" element={<Navigate to="/browse/lifestyle" replace />} />
            <Route path="/documentaries" element={<Navigate to="/browse/discover" replace />} />
            <Route path="/talk-shows" element={<Navigate to="/browse/us-tv" replace />} />
            <Route path="/arabic-content" element={<Navigate to="/browse/arabic" replace />} />
            <Route path="/watchlist" element={<Navigate to="/favorites" replace />} />

            <Route path="/profile" element={<Navigate to="/favorites" replace />} />
            <Route path="/browse/premium" element={<Navigate to="/browse/movies" replace />} />
            <Route path="*" element={<Page><NotFound /></Page>} />
          </Routes>
        </GuideProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

createRoot(document.getElementById("root")!).render(<App />);
