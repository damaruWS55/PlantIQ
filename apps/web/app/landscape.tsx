// Original illustrative terrain. All paths use drawing units, never geographic data.
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Grove({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#124c40">
      <path d="M-2 0 Q0 -27 2 -38 L3 0Z" />
      {range(10).map((i) => (
        <path
          key={i}
          transform={`rotate(${i * 31 - 125} 1 -35)`}
          d="M1 -34Q-8 -56 7 -67 Q2 -62 3 -53L1 -55L3 -48L1 -50L3 -43Z"
        />
      ))}
    </g>
  );
}

export default function Landscape() {
  return (
    <svg
      className="landscape"
      viewBox="0 0 800 780"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".57"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <clipPath id="east">
          <path d="M-30 625C180 451 479 533 842 360V800H-30Z" />
        </clipPath>
        <clipPath id="west">
          <path d="M-50 420Q104 441 246 525T835 655V810H-50Z" />
        </clipPath>
        <clipPath id="near">
          <path d="M-10 763C232 598 572 665 820 509V810H-10Z" />
        </clipPath>
      </defs>
      <path
        fill="#94bca0"
        d="M0 310L71 280 100 289 134 283 194 316 260 348 346 320 411 347 476 337 589 377 661 314 700 307 745 270 800 261V565H0Z"
      />
      <path
        fill="#689e85"
        d="M0 302L42 304 123 340 167 335 250 383 288 373 315 381 368 358 432 364 513 400 630 347 700 351 800 301V580H0Z"
      />
      <path
        fill="#377d69"
        d="M0 333Q55 343 115 379L219 388Q257 409 384 420L534 441L660 370L731 375L800 352V583H0Z"
      />
      <path fill="#246656" d="M0 370Q139 415 231 415T550 494L800 409V622H0Z" />
      <path fill="#aac37b" d="M0 506Q230 416 365 457T800 394V700H0Z" />
      {range(19).map((i) => (
        <path
          key={i}
          d={`M0 ${496 + i * 6}Q230 ${405 + i * 8} 365 ${456 + i * 5}T800 ${405 + i * 6}`}
          fill="none"
          stroke="#54855a"
          strokeWidth="3"
        />
      ))}
      {range(22).map((i) => (
        <Grove
          key={i}
          x={240 + i * 7}
          y={446 + Math.sin(i / 8) * 14}
          s={0.23 + 0.16 * Math.cos(i * 7)}
        />
      ))}
      <g clipPath="url(#east)">
        <path fill="#acd174" d="M0 350H800V780H0Z" />
        {range(45).map((i) => (
          <path
            key={i}
            d={`M-20 ${633 + i * 12}C180 ${459 + i * 12} 479 ${541 + i * 8} 840 ${370 + i * 12}`}
            stroke="#498646"
            strokeWidth={6 + i * 0.33}
            fill="none"
          />
        ))}
      </g>
      {range(14).map((i) => (
        <Grove
          key={i}
          x={534 + i * 15}
          y={466 - i * 4.25}
          s={0.25 + 0.36 * Math.abs(Math.cos(i * 31))}
        />
      ))}
      <g clipPath="url(#west)">
        <path fill="#256449" d="M0 400H800V800H0Z" />
        {range(45).map((i) => (
          <path
            key={i}
            d={`M-50 ${425 + i * 13}Q104 ${446 + i * 8} 246 ${530 + i * 10}T835 ${660 + i * 12}`}
            stroke="#72a448"
            strokeWidth={6 + i * 0.04}
            fill="none"
          />
        ))}
        <path d="M-10 721Q140 559 422 584Q162 579 11 762Z" fill="#d6ce90" />
      </g>
      {range(8).map((i) => (
        <Grove
          key={i}
          x={46 + i * 20}
          y={446 + i * 8}
          s={0.46 + 0.64 * Math.abs(Math.sin(i * 4))}
        />
      ))}
      <g clipPath="url(#near)">
        <path d="M0 490H800V800H0Z" fill="#0d4b3c" />
        {range(21).map((i) => (
          <path
            key={i}
            fill="none"
            stroke="#368057"
            strokeWidth={8 + i * 0.6}
            d={`M-10 ${774 + i * 18}C232 ${610 + i * 21} 572 ${677 + i * 26} 820 ${521 + i * 17}`}
          />
        ))}
      </g>
      <Grove x={707} y={592} s={1.65} />
      <Grove x={754} y={564} s={1.21} />
      <path fill="#073e34" d="M0 756Q252 683 435 727T800 684V780H0Z" />
      <path d="M0 0H800V780H0Z" filter="url(#grain)" opacity=".085" />
    </svg>
  );
}
