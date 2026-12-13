import type { Subject } from "@/lib/types";

/**
 * Quiet, geometric compositions that give each subject its own visual
 * signature, in the spirit of notebook studies. Drawn with currentColor so a
 * parent decides the tone (white on a deep hero, hue on a tinted card).
 */
export function SubjectArt({
  subject,
  className,
}: {
  subject: Subject;
  className?: string;
}) {
  const common = {
    viewBox: "0 0 240 240",
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    className,
    "aria-hidden": true,
  };
  if (subject === "Math")
    return (
      <svg {...common}>
        <circle cx="104" cy="112" r="68" strokeWidth="1.5" opacity="0.5" />
        <path d="M104 44v136M36 112h136" strokeWidth="1.5" opacity="0.35" />
        <path
          d="M104 112V44a68 68 0 0 1 68 68z"
          fill="currentColor"
          fillOpacity="0.22"
          strokeWidth="2"
        />
        <circle cx="170" cy="164" r="38" strokeWidth="1.5" opacity="0.6" />
        <path
          d="M170 164v-38a38 38 0 0 1 38 38zM170 164h38a38 38 0 0 1-38 38z"
          fill="currentColor"
          fillOpacity="0.14"
          strokeWidth="1.5"
        />
        {[0, 1, 2, 3, 4].map((i) => (
          <circle
            key={i}
            cx={30 + i * 14}
            cy="206"
            r="2.2"
            fill="currentColor"
            stroke="none"
            opacity={0.25 + i * 0.12}
          />
        ))}
      </svg>
    );
  if (subject === "English")
    return (
      <svg {...common}>
        <rect
          x="58"
          y="34"
          width="124"
          height="164"
          rx="14"
          strokeWidth="1.5"
          opacity="0.55"
        />
        <rect
          x="42"
          y="50"
          width="124"
          height="164"
          rx="14"
          fill="currentColor"
          fillOpacity="0.1"
          strokeWidth="2"
        />
        {[84, 104, 124, 144, 164].map((y, i) => (
          <path
            key={y}
            d={`M64 ${y}h${i === 4 ? 46 : 80}`}
            strokeWidth="2"
            opacity={i === 1 ? 0.95 : 0.4}
          />
        ))}
        <path
          d="M178 60c10 4 16 12 16 24M196 54c10 4 16 12 16 24"
          strokeWidth="2.4"
          opacity="0.7"
        />
        <path d="M64 104h80" strokeWidth="8" opacity="0.16" />
      </svg>
    );
  if (subject === "Science")
    return (
      <svg {...common}>
        <ellipse
          cx="120"
          cy="120"
          rx="88"
          ry="34"
          strokeWidth="1.5"
          opacity="0.55"
        />
        <ellipse
          cx="120"
          cy="120"
          rx="88"
          ry="34"
          strokeWidth="1.5"
          opacity="0.55"
          transform="rotate(60 120 120)"
        />
        <ellipse
          cx="120"
          cy="120"
          rx="88"
          ry="34"
          strokeWidth="1.5"
          opacity="0.55"
          transform="rotate(120 120 120)"
        />
        <circle
          cx="120"
          cy="120"
          r="16"
          fill="currentColor"
          fillOpacity="0.28"
          strokeWidth="2"
        />
        <circle cx="206" cy="120" r="6" fill="currentColor" stroke="none" />
        <circle
          cx="77"
          cy="45"
          r="5"
          fill="currentColor"
          stroke="none"
          opacity="0.7"
        />
        <circle
          cx="77"
          cy="195"
          r="4"
          fill="currentColor"
          stroke="none"
          opacity="0.5"
        />
      </svg>
    );
  return (
    <svg {...common}>
      <circle
        cx="118"
        cy="120"
        r="82"
        fill="currentColor"
        fillOpacity="0.1"
        strokeWidth="2"
      />
      <ellipse
        cx="118"
        cy="120"
        rx="38"
        ry="82"
        strokeWidth="1.5"
        opacity="0.55"
      />
      <path d="M118 38v164" strokeWidth="1.5" opacity="0.55" />
      <path
        d="M44 84h148M36 120h164M44 156h148"
        strokeWidth="1.5"
        opacity="0.4"
      />
      <path
        d="M84 70c12 8 30 6 38 18s-4 26 8 34 26-2 30 10"
        strokeWidth="2.4"
        opacity="0.85"
      />
      <circle cx="160" cy="132" r="5" fill="currentColor" stroke="none" />
    </svg>
  );
}
