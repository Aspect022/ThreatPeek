/** A normal-looking shop page, with a lens showing the leaked key in its source. */
export function PeekIllustration({ className }: { className?: string }) {
  const code = [
    { y: 214, text: "const config = {" },
    { y: 238, text: '  region: "ap-south-1",' },
    { y: 262, text: "  stripeSecret:" },
    { y: 288, text: '  "sk_live_u8jz••••••••",', leaked: true },
    { y: 314, text: "  debug: true," },
    { y: 338, text: "};" },
  ]

  return (
    <svg
      viewBox="0 0 560 460"
      className={className}
      role="img"
      aria-label="A shop website with a magnifying lens showing a secret key in its source code"
    >
      <defs>
        <clipPath id="peek-window">
          <rect x="20" y="20" width="500" height="380" rx="14" />
        </clipPath>
        <clipPath id="peek-lens">
          <circle cx="338" cy="272" r="122" />
        </clipPath>
      </defs>

      <rect x="32" y="36" width="500" height="380" rx="14" fill="#152a9e" />
      <g clipPath="url(#peek-window)">
        <rect x="20" y="20" width="500" height="380" fill="#ffffff" />
        <rect x="20" y="20" width="500" height="38" fill="#e8ebf4" />
        <circle cx="42" cy="39" r="5" fill="#b9c0d4" />
        <circle cx="60" cy="39" r="5" fill="#b9c0d4" />
        <circle cx="78" cy="39" r="5" fill="#b9c0d4" />
        <rect x="104" y="29" width="300" height="20" rx="10" fill="#ffffff" />
        <rect x="20" y="58" width="500" height="150" fill="#f2c9a1" />
        <path d="M330 208c0-62 44-104 104-104s86 40 86 104z" fill="#8a4b2a" />
        <path d="M372 208c0-46 30-76 70-76s78 30 78 76z" fill="#6d3820" />
        <rect x="48" y="88" width="190" height="18" rx="4" fill="#3a2114" />
        <rect x="48" y="114" width="140" height="18" rx="4" fill="#3a2114" />
        <rect x="48" y="150" width="92" height="30" rx="15" fill="#3a2114" />
        {[48, 164, 280, 396].map((x, i) => (
          <g key={x}>
            <rect x={x} y="232" width="100" height="84" rx="8" fill={["#a8623a", "#5d3322", "#cf8f57", "#e2b98d"][i]} />
            <rect x={x} y="328" width="74" height="10" rx="3" fill="#3a2114" />
            <rect x={x} y="346" width="44" height="9" rx="3" fill="#c9c3bf" />
          </g>
        ))}
      </g>

      <path d="M428 362l70 70" stroke="#0c1a66" strokeWidth="30" strokeLinecap="round" />
      <path d="M428 362l66 66" stroke="#10131f" strokeWidth="22" strokeLinecap="round" />
      <circle cx="338" cy="272" r="134" fill="#10131f" />
      <g clipPath="url(#peek-lens)">
        <circle cx="338" cy="272" r="122" fill="#171b2b" />
        <rect x="216" y="270" width="244" height="27" fill="#d4213d" />
        <g fontSize="14.5" style={{ fontFamily: "var(--font-mono), monospace", whiteSpace: "pre" }}>
          {code.map((line) => (
            <text key={line.y} x="236" y={line.y} fill={line.leaked ? "#ffffff" : "#aab3cf"}>
              {line.text}
            </text>
          ))}
        </g>
      </g>
      <path d="M246 214a108 108 0 0 1 62-46" stroke="#ffffff" strokeOpacity=".5" strokeWidth="6" strokeLinecap="round" fill="none" />
    </svg>
  )
}
