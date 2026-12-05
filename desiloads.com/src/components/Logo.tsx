import { Link } from "react-router";

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link to="/" className={inverse ? "brand brand-inverse" : "brand"} aria-label="desiloads.com home">
      <svg className="brand-mark" viewBox="0 0 340 190" aria-hidden="true">
        <path className="brand-navy" d="M16 29C78 18 143 22 203 40L185 73C128 56 74 53 29 59Z" />
        <path className="brand-blue" d="M31 70C88 60 139 64 184 77L169 106C124 94 81 93 45 100Z" />
        <path className="brand-cyan" d="M52 111C97 103 133 105 168 115L169 143C127 133 93 134 67 140Z" />
        <path className="brand-navy" d="M183 42H226L248 75L285 84C294 87 299 92 302 100L315 130V148H281C278 127 263 114 243 114C223 114 208 127 205 148H169V75Z" />
        <path className="brand-blue" d="M169 75L183 42V148H169Z" />
        <path className="brand-cyan" d="M194 55H220L237 80H194Z" />
        <path className="brand-navy" d="M207 55H211V80H207Z" />
        <path className="brand-blue" d="M254 92L282 97L292 111H260Z" />
        <path className="brand-cyan" d="M304 121L312 130V139H304Z" />
        <path className="brand-navy" d="M300 148H322V157H292Z" />
        <circle className="brand-navy" cx="243" cy="150" r="29" />
        <circle className="brand-white" cx="243" cy="150" r="17" />
        <circle className="brand-blue" cx="243" cy="150" r="8" />
      </svg>
      <span className="brand-copy">
        <span className="brand-wordmark">DESI<span className="brand-loads">LOADS</span><span className="brand-domain">.COM</span></span>
      </span>
    </Link>
  );
}
