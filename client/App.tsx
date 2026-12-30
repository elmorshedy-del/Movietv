import "./global.css";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import Door from "@/components/door/Door";
import { onLocked, readSession } from "@/lib/session";

/** A slow channel list should not keep her waiting outside. */
const LONGEST_WAIT_MS = 4_000;

type Stage = "looking" | "locked" | "opening" | "open" | { problem: string };

/**
 * The front of the site: the password screen, and behind it everything else.
 * The rest is a separate download that the server refuses until she is signed in.
 */
function App() {
  const [stage, setStage] = useState<Stage>("looking");
  const [Site, setSite] = useState<ComponentType<{ onReady: () => void }> | null>(null);
  const siteReadyRef = useRef<() => void>(() => {});

  const bringInSite = useCallback(async (next: "opening" | "open") => {
    try {
      const { default: Loaded } = await import("./Site");
      setSite(() => Loaded);
      setStage(next);
    } catch {
      setStage({ problem: "Can't reach the site. Check your connection." });
    }
  }, []);

  useEffect(() => {
    readSession()
      .then((session) => {
        if (session.signedIn) return bringInSite("open");
        setStage(
          session.hasPassword
            ? "locked"
            : { problem: "This site has no password yet, so it stays closed. Set SITE_PASSWORD on the server." },
        );
      })
      .catch((error: Error) => setStage({ problem: error.message }));
  }, [bringInSite]);

  useEffect(() => onLocked(() => setStage("locked")), []);

  const letHerIn = useCallback(async () => {
    const ready = new Promise<void>((resolve) => {
      siteReadyRef.current = resolve;
      window.setTimeout(resolve, LONGEST_WAIT_MS);
    });
    await bringInSite("opening");
    await ready;
  }, [bringInSite]);
  const markReady = useCallback(() => siteReadyRef.current(), []);

  if (typeof stage === "object") {
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <p role="alert" className="max-w-sm text-[17px] leading-7 text-white/75">
            {stage.problem}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 h-11 rounded-full bg-[#e8707f] px-6 text-sm font-semibold text-[#1c0a0d] transition-colors hover:bg-[#f28793]"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {Site && (stage === "opening" || stage === "open") ? (
        // Nothing behind the night sky can be clicked or tabbed to yet.
        <div key="site" {...(stage === "opening" ? { inert: "" } : {})}>
          <Site onReady={markReady} />
        </div>
      ) : null}
      {stage === "locked" || stage === "opening" ? (
        <Door key="door" onSignedIn={letHerIn} onOpened={() => setStage((now) => (now === "opening" ? "open" : now))} />
      ) : null}
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
