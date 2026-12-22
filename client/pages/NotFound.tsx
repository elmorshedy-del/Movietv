import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center px-5 text-center">
      <div>
        <h1 className="font-display text-[32px] text-white">There's nothing here</h1>
        <p className="mt-2 text-[15px] text-white/65">The link may be old or mistyped.</p>
        <Link
          to="/"
          className="mt-6 inline-flex h-11 items-center rounded-full bg-[#e8707f] px-5 text-sm font-semibold text-[#1c0a0d] transition-colors hover:bg-[#f28793]"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
