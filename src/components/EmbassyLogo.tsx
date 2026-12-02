interface EmbassyLogoProps {
  className?: string;
}

export default function EmbassyLogo({ className = 'h-10 w-auto' }: EmbassyLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 360 250"
      role="img"
      aria-label="Embassy Food Canteen emblem"
      className={className}
    >
      {/* Crisp white die-cut medallion matching the storefront signboard */}
      <path
        d="M54 92 C36 62, 56 18, 108 18 C134 18, 148 24, 168 24 C228 24, 266 56, 272 90 C318 88, 344 98, 344 126 C344 152, 316 164, 276 162 C264 198, 224 226, 152 228 C78 230, 22 186, 24 134 C25 114, 38 98, 54 92 Z"
        fill="#FFFFFF"
        stroke="#3D2222"
        strokeOpacity="0.22"
        strokeWidth="3"
      />

      {/* Upper-right deep brown tapering crescent swoosh */}
      <path
        d="M148 34 C205 28, 256 64, 245 128 C242 86, 204 49, 149 45 Z"
        fill="#3D2222"
      />

      {/* Left-side subtle dark brown framing arc */}
      <path
        d="M54 76 C38 98, 34 126, 40 148 C39 124, 46 98, 59 80 Z"
        fill="#3D2222"
      />

      {/* Lower-left warm golden crescent arc */}
      <path
        d="M36 116 C32 184, 108 228, 208 182 C122 208, 52 174, 41 116 Z"
        fill="#E5AD45"
      />

      {/* Tilted golden chef's hat (toque) top-left */}
      <g transform="translate(106, 62) rotate(-10)">
        <path
          d="M-32 4 C-46 -4, -44 -26, -24 -28 C-20 -42, 6 -44, 14 -30 C34 -32, 44 -12, 30 2 L24 14 L-26 14 Z"
          fill="#E5AD45"
          stroke="#3D2222"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M-24 -12 C-18 -18, -10 -16, -6 -10 M6 -16 C12 -20, 20 -16, 24 -8"
          fill="none"
          stroke="#3D2222"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M-27 12 C-10 8, 10 8, 27 12 L24 22 C8 18, -8 18, -24 22 Z"
          fill="#E5AD45"
          stroke="#3D2222"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M-25 22 C-8 16, 8 16, 25 22 L27 33 C9 25, -9 25, -27 33 Z"
          fill="#3D2222"
        />
      </g>

      {/* Horizontal slotted kitchen spatula */}
      <g fill="#3D2222">
        <path d="M126 105 C126 99, 134 98, 152 100 L254 106 L254 111 L152 110 C134 111, 126 110, 126 105 Z" />
        <circle cx="135" cy="104.5" r="2.6" fill="#FFFFFF" />
        <path
          fillRule="evenodd"
          d="M254 106 C268 103, 276 92, 290 92 L322 93 C328 93, 331 98, 331 108 C331 118, 327 123, 321 123 L289 122 C275 122, 268 112, 254 111 Z
             M284 97 L319 98 L319 101.5 L284 100.5 Z
             M284 104 L321 104.5 L321 108 L284 107.5 Z
             M284 110.5 L321 111 L321 114.5 L284 114 Z
             M284 117 L319 117.5 L319 120.5 L284 120 Z"
        />
      </g>

      {/* "Embassy" display script wordmark */}
      <text
        x="48"
        y="153"
        fill="#3D2222"
        style={{
          fontFamily: "'Fraunces', Georgia, serif",
          fontStyle: 'italic',
          fontWeight: 700,
          fontSize: '58px',
          letterSpacing: '-1.5px',
        }}
      >
        Embassy
      </text>

      {/* "FOOD CANTEEN" crisp uppercase subtitle */}
      <text
        x="184"
        y="176"
        textAnchor="middle"
        fill="#3D2222"
        style={{
          fontFamily: "'DM Sans', system-ui, sans-serif",
          fontWeight: 700,
          fontSize: '15.5px',
          letterSpacing: '1.6px',
        }}
      >
        FOOD CANTEEN
      </text>
    </svg>
  );
}
