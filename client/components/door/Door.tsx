import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { SessionError, signIn } from "@/lib/session";
import { DOOR_LINE, SITE_NAME } from "@/lib/site";
import { cn } from "@/lib/utils";
import { NightSky } from "./night-sky";

/** What is left of the screen once a phone's keyboard is up. */
function readView() {
  const view = window.visualViewport;
  return {
    width: window.innerWidth,
    height: view?.height ?? window.innerHeight,
    top: view?.offsetTop ?? 0,
  };
}

/** The line, the field and its message, with a little air around them. */
const FORM_HEIGHT = 170;

const prefersCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface DoorProps {
  /** Brings in the site behind the night sky; done once it can be looked at. */
  onSignedIn: () => Promise<void>;
  onOpened: () => void;
}

export default function Door({ onSignedIn, onOpened }: DoorProps) {
  const [password, setPassword] = useState("");
  const [isVisible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<"waiting" | "checking" | "right" | "opening">("waiting");
  const [view, setView] = useState(readView);
  const [calm] = useState(prefersCalm);
  const [isWritten, setWritten] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heartRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const skyRef = useRef<NightSky | null>(null);

  // Whatever the keyboard leaves, the password itself always has room.
  const heartSize = Math.max(90, Math.min(view.width * 0.8, view.height * 0.48, view.height - FORM_HEIGHT, 420));

  useLayoutEffect(() => {
    const sky = new NightSky(
      canvasRef.current!,
      (scale) => heartRef.current?.style.setProperty("--beat", scale.toFixed(4)),
      calm,
    );
    skyRef.current = sky;
    return () => {
      sky.destroy();
      skyRef.current = null;
    };
  }, [calm]);

  useEffect(() => {
    const update = () => setView(readView());
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, []);

  useLayoutEffect(() => {
    const fit = () => {
      const screen = rootRef.current!.getBoundingClientRect();
      const heart = heartRef.current!.getBoundingClientRect();
      skyRef.current?.resize(screen.width, screen.height, {
        x: heart.left + heart.width / 2,
        y: heart.top + heart.height / 2,
        size: heartSize,
      });
    };
    fit();
    // The site's scrollbar can appear behind the sky and make it a little narrower.
    const observer = new ResizeObserver(fit);
    observer.observe(rootRef.current!);
    return () => observer.disconnect();
  }, [view, heartSize, error]);

  useEffect(() => {
    // The name appears in its own handwriting, never in a stand-in font first.
    const show = () => setWritten(true);
    const latest = window.setTimeout(show, 2_000);
    document.fonts.load("40px Allura").then(show, show);
    return () => window.clearTimeout(latest);
  }, []);

  useEffect(() => {
    // On a phone the keyboard should only come up when she asks for it.
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, []);

  function type(value: string) {
    setPassword(value);
    setError(null);
    skyRef.current?.setTyped([...value].length);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password.trim() || step !== "waiting") return;
    setError(null);
    setStep("checking");
    try {
      await signIn(password);
    } catch (problem) {
      if (problem instanceof SessionError && problem.status === 401) {
        skyRef.current?.refuse();
        setPassword("");
      }
      setError(problem instanceof Error ? problem.message : "Try again in a moment.");
      setStep("waiting");
      inputRef.current?.focus();
      return;
    }
    inputRef.current?.blur();
    setStep("right");
    await Promise.all([skyRef.current?.fill(), onSignedIn()]);
    setStep("opening");
    if (calm) await new Promise((resolve) => window.setTimeout(resolve, 500));
    else await skyRef.current?.open();
    onOpened();
  }

  const isDone = step === "right" || step === "opening";

  return (
    <div
      ref={rootRef}
      data-door={step}
      className={cn("fixed inset-0 z-[100] overflow-hidden", calm && step === "opening" && "opacity-0 transition-opacity duration-500")}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <div
        className="absolute inset-x-0 top-0 flex flex-col items-center justify-center px-6"
        style={{ height: view.height, transform: `translateY(${view.top}px)` }}
      >
        <div ref={heartRef} className="grid shrink-0 place-items-center" style={{ width: heartSize, height: heartSize * 0.92 }}>
          <h1
            className={cn(
              "font-script leading-none text-[#fbeee7] [text-shadow:0_0_24px_rgba(240,118,134,.55)] transition-opacity duration-700",
              (!isWritten || step === "opening") && "opacity-0",
            )}
            style={{ fontSize: heartSize * 0.205, transform: "scale(var(--beat, 1)) translateY(-22%)" }}
          >
            {SITE_NAME}
          </h1>
        </div>

        <form
          onSubmit={submit}
          className={cn(
            "mt-[3vh] w-full max-w-[360px] shrink-0 text-center transition duration-500",
            isDone && "pointer-events-none translate-y-4 opacity-0",
          )}
        >
          <label htmlFor="site-password" className="block font-display text-[21px] leading-7 text-[#f8f1ec]">
            {DOOR_LINE}
          </label>
          <div className="mt-5 flex h-[54px] items-center rounded-full border border-white/15 bg-black/35 pl-5 pr-1.5 backdrop-blur-sm transition-colors focus-within:border-[#f28793]">
            <input
              ref={inputRef}
              id="site-password"
              name="password"
              type={isVisible ? "text" : "password"}
              value={password}
              onChange={(event) => type(event.target.value)}
              readOnly={step !== "waiting"}
              placeholder="Our password"
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={200}
              aria-invalid={error !== null}
              aria-describedby="site-password-error"
              // 16px text: anything smaller makes iPhones zoom the page on focus.
              className="h-full min-w-0 flex-1 bg-transparent text-base text-white caret-[#f28793] placeholder:text-white/45 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setVisible(!isVisible)}
              aria-label={isVisible ? "Hide the password" : "Show the password"}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white/55 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c]"
            >
              {isVisible ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
            </button>
            <button
              type="submit"
              disabled={!password.trim() || step !== "waiting"}
              className="ml-1 h-[42px] shrink-0 rounded-full rose-gradient px-5 text-sm font-semibold text-[#1c0a0d] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f8a8ae] focus-visible:ring-offset-2 focus-visible:ring-offset-[#160b10] disabled:bg-white/10 disabled:bg-none disabled:text-white/45"
            >
              {step === "checking" ? "Opening…" : "Open"}
            </button>
          </div>
          <p id="site-password-error" role="alert" className="mt-3 min-h-[24px] text-[15px] leading-6 text-[#ffa3ad]">
            {error}
          </p>
        </form>
      </div>
    </div>
  );
}
