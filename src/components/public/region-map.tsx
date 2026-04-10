"use client";

import { useState } from "react";
import { Home as HomeIcon, Star } from "lucide-react";

import { useLocale } from "@/i18n/locale-context";

/**
 * Regional coverage map: GCC countries + Egypt + Yemen.
 *
 * Each country is filled with its national flag, by drawing a real SVG <image>
 * sized to the country's bounding box and clipping it to the country shape via
 * <clipPath>. We previously used <pattern> for this, but pattern + image +
 * preserveAspectRatio="slice" had inconsistent rendering across browsers
 * (Egypt rendered fine but other countries showed only a tiny dot of flag).
 *
 * Outlines come from real Natural-Earth-derived GeoJSON, projected and thinned
 * by `scripts/build-map-paths.cjs`.
 *
 * Projection used to convert lon/lat → SVG x/y in the viewBox:
 *   x = (lon - 22) * (800 / 38)   // 22°E .. 60°E across the width
 *   y = (33 - lat) * (500 / 21)   // 33°N .. 12°N down the height
 *
 * The viewBox is cropped to `40 10 770 490` so the rendered map sits tight
 * around the actual country shapes (no empty padding from the projection
 * window).
 */

/**
 * Compute the bounding box of an SVG path consisting only of `M`/`L` commands
 * (which is what `scripts/build-map-paths.cjs` emits — no curves, no arcs).
 * Returns the same shape as SVG `getBBox()` so it can be used to position an
 * <image> that fully covers the country.
 */
function pathBoundingBox(...paths: ReadonlyArray<string>): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const re = /[ML]\s*(-?[\d.]+)\s+(-?[\d.]+)/g;
  for (const d of paths) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(d)) !== null) {
      const x = parseFloat(match[1]);
      const y = parseFloat(match[2]);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

type CountryId = "eg" | "sa" | "kw" | "bh" | "qa" | "ae" | "om" | "ye";

type RegionCountry = {
  id: CountryId;
  nameKey:
    | "countryEgypt"
    | "countryKsa"
    | "countryUae"
    | "countryBahrain"
    | "countryQatar"
    | "countryKuwait"
    | "countryOman"
    | "countryYemen";
  /** Outer outline of the country */
  path: string;
  /** Optional extra disconnected pieces (e.g., Oman's Musandam exclave) */
  extraPaths?: ReadonlyArray<string>;
  /** Where to draw the country's text label */
  labelX: number;
  labelY: number;
  /** Where to draw the major-city star marker */
  starX: number;
  starY: number;
  /** Where to draw the numbered count badge */
  badgeX: number;
  badgeY: number;
  /** Number of locations in this country (shown inside the badge) */
  count: number;
  /** When true, the badge shows a small house icon instead of a number */
  isHq?: boolean;
};

// Country outlines below were generated from real Natural-Earth-derived
// GeoJSON via `scripts/build-map-paths.cjs`, projected through the same
// equirectangular formula declared above. They are intentionally thinned
// (drop points closer than ~0.4 SVG units) to keep the bundle small while
// still tracing the actual coastlines and borders.
const REGION_COUNTRIES: ReadonlyArray<RegionCountry> = [
  {
    id: "eg",
    nameKey: "countryEgypt",
    path:
      "M 272.1 83.3 L 266.1 92.9 L 261.6 110.9 L 255.9 123.3 L 251 127.4 L 244 119.7 L 234.5 109.1 L 219.4 75 L 217.3 77.1 L 226 102.3 L 238.9 126.2 L 254.8 163.3 L 262.6 176.2 L 269.4 189.7 L 288.3 216 L 284.1 220.2 L 284.8 235.7 L 309.3 257 L 313 261.9 L 229.5 261.9 L 147.8 261.9 L 63.2 261.9 L 63.2 174.2 L 63.2 89.6 L 56.8 70.4 L 62.3 55.7 L 59 45.5 L 66.6 34.1 L 94.6 33.7 L 114.9 40 L 135.8 47 L 145.5 50.7 L 161.8 43.2 L 170.4 36.3 L 189 34.4 L 204 37.4 L 209.7 49.2 L 214.6 41.4 L 231.5 47 L 247.9 48.4 L 258.2 42.4 L 272.1 83.3 Z",
    labelX: 165,
    labelY: 165,
    starX: 232,
    starY: 88, // Cairo (~30.04N, 31.24E)
    badgeX: 140,
    badgeY: 215,
    count: 4,
  },
  {
    id: "sa",
    nameKey: "countryKsa",
    path:
      "M 437.5 396.5 L 434.7 386.3 L 428.4 379.1 L 426.8 369.6 L 415.9 361.1 L 404.7 341.2 L 398.7 321.8 L 384.2 305.4 L 374.8 301.5 L 360.8 278.8 L 358.4 262.2 L 359.3 248.1 L 347.2 221.7 L 337.3 212.4 L 326 207.5 L 319 193.8 L 320.2 188.5 L 314.4 176.1 L 308.2 170.8 L 300 153.1 L 287.2 133.9 L 276.4 117.5 L 265.9 117.7 L 269.2 104.6 L 270.2 96.3 L 272.8 86.7 L 296.2 90.5 L 305.3 83.2 L 310.3 74.6 L 326.4 71.3 L 329.9 63.4 L 336.8 59.3 L 315.8 35.5 L 358 23.6 L 362 20 L 387.4 26.4 L 418.7 43.1 L 478.1 91 L 517.2 92.9 L 536 95.2 L 541.2 106.5 L 556.1 105.9 L 564.4 126.4 L 574.7 131.9 L 578.3 140.2 L 592.7 150.2 L 594 160.1 L 591.9 168 L 594.5 176 L 600.6 182.7 L 603.4 190.5 L 606.5 196.3 L 612.9 201 L 618.7 199.3 L 622.7 208.4 L 623.5 213.9 L 631.6 238.1 L 694.9 250.1 L 699.1 245 L 708.8 261.9 L 694.7 309.5 L 631.6 333.3 L 570.9 342.5 L 551.2 353.2 L 536.1 378.2 L 526.3 382.1 L 521.1 374.2 L 513 375.4 L 492.6 373 L 488.8 370.6 L 464.5 371.2 L 458.8 373.3 L 450.1 367.1 L 444.5 378.8 L 446.7 388.9 L 437.5 396.5 Z",
    labelX: 480,
    labelY: 230,
    starX: 522,
    starY: 198, // Riyadh (~24.71N, 46.67E)
    badgeX: 430,
    badgeY: 290,
    count: 8,
  },
  {
    id: "kw",
    nameKey: "countryKuwait",
    path:
      "M 546.8 72 L 551.2 82.5 L 549.3 87.9 L 556.1 105.9 L 541.2 106.5 L 536 95.2 L 517.2 92.9 L 532.7 70 L 546.8 72 Z",
    labelX: 537,
    labelY: 60,
    starX: 547,
    starY: 87, // Kuwait City (~29.38N, 47.99E)
    badgeX: 580,
    badgeY: 88,
    count: 2,
  },
  {
    id: "bh",
    nameKey: "countryBahrain",
    // Bahrain: main island plus three smaller islands.
    path:
      "M 601.1 162 L 602 162.8 L 602.2 162.5 L 602.5 162.3 L 602.8 163.2 L 602.8 163.9 L 602.4 164 L 602.5 165.4 L 602.5 167.5 L 602.2 170.1 L 602 170.6 L 601.4 171.7 L 601.2 171 L 601 170.2 L 600.7 169.4 L 600.2 168.7 L 599.3 167.7 L 599.2 167 L 599.6 166.2 L 599.8 165.5 L 599.7 164.6 L 599.4 163.7 L 599 163.1 L 598.9 162.4 L 599.2 161.3 L 599.6 160.9 L 600.1 160.9 L 600.7 161.1 L 601.8 160.9 L 602.1 161.3 L 602.3 161.7 L 602 162 L 601.4 161.9 Z",
    extraPaths: [
      "M 605.8 173.3 L 606.3 173.1 L 606.1 173.7 L 606.2 174.2 L 605.8 174.3 L 605.6 174.9 L 605.8 175.3 L 605.6 175.7 L 605.5 176.2 L 605.4 176.7 L 605 176.3 L 605.2 175.7 L 605.2 175.1 L 605.1 174.7 L 605.2 174.1 L 605.4 173.8 L 605.7 173.4 Z",
      "M 602.1 160 L 602.8 159.8 L 603.3 160.1 L 603.3 160.8 L 603.6 161.3 L 603.8 161.7 L 603.3 161.6 L 603.1 161 L 602.5 160.8 L 602.1 160.4 Z",
      "M 597.8 162.5 L 598.3 162.7 L 598.3 163.1 L 598.4 163.8 L 597.6 163.7 L 597.5 162.9 L 597.8 162.5 Z",
    ],
    labelX: 645,
    labelY: 158,
    starX: 601,
    starY: 165, // Manama
    badgeX: 638,
    badgeY: 175,
    count: 1,
    isHq: true,
  },
  {
    id: "qa",
    nameKey: "countryQatar",
    path:
      "M 606.5 196.3 L 605.1 179 L 610.8 166.5 L 616.6 163.9 L 622.9 171.4 L 623.3 185.3 L 618.7 199.3 L 612.9 201 L 606.5 196.3 Z",
    labelX: 660,
    labelY: 195,
    starX: 614,
    starY: 184, // Doha
    badgeX: 645,
    badgeY: 205,
    count: 2,
  },
  {
    id: "ae",
    nameKey: "countryUae",
    path:
      "M 622.7 208.4 L 626.5 207.3 L 627.3 213.8 L 643.7 210.1 L 661.1 210.7 L 673.9 211.4 L 688.3 195.3 L 704 180 L 717.3 165.3 L 721.3 173.5 L 724.1 192.3 L 713.4 192.4 L 711.7 207.9 L 715.4 211.2 L 705.9 215.9 L 705.8 225.6 L 699.7 235.5 L 699.1 245 L 694.9 250.1 L 631.6 238.1 L 623.5 213.9 L 622.7 208.4 Z",
    labelX: 670,
    labelY: 218,
    starX: 698,
    starY: 198, // Dubai
    badgeX: 718,
    badgeY: 230,
    count: 5,
  },
  {
    id: "om",
    nameKey: "countryOman",
    path:
      "M 776 283 L 768.2 299.3 L 758.6 298.1 L 754.2 303.7 L 750.9 315.8 L 753.4 331.7 L 751.5 334.6 L 741.8 334.6 L 728.6 343.5 L 726.6 355.1 L 721.8 360.1 L 708.7 359.9 L 700.4 365.9 L 700.5 375.5 L 690.3 382.1 L 678.7 379.9 L 664.6 387.9 L 654.9 389.3 L 648 372.6 L 631.6 333.3 L 694.7 309.5 L 708.8 261.9 L 699.1 245 L 699.7 235.5 L 705.8 225.6 L 705.9 215.9 L 715.4 211.2 L 711.7 207.9 L 713.4 192.4 L 724.1 192.3 L 733.6 208.5 L 745.3 217.2 L 760.8 220.3 L 773.2 224.6 L 782.7 238.3 L 788.4 246.2 L 796 249.2 L 795.9 254.5 L 788.3 268.7 L 784.9 275.4 L 776 283 Z",
    labelX: 730,
    labelY: 320,
    starX: 760,
    starY: 230, // Muscat
    badgeX: 740,
    badgeY: 365,
    count: 2,
  },
  {
    id: "ye",
    nameKey: "countryYemen",
    path:
      "M 654.9 389.3 L 639.7 395.7 L 635.6 406.2 L 635.1 414.3 L 614.2 424.4 L 580.5 435.5 L 561.7 452.3 L 552.4 453.6 L 546.1 452.2 L 533.8 462.1 L 520.4 466.7 L 502.7 467.9 L 497.4 469.3 L 492.8 475.5 L 487.2 477.3 L 484 483.3 L 473.6 482.8 L 466.8 486 L 452.3 484.8 L 446.8 470.9 L 447.4 457.9 L 444 450.9 L 439.8 433.3 L 433.8 423.5 L 438 422.3 L 435.8 411.5 L 438.4 406.9 L 437.5 396.5 L 446.7 388.9 L 444.5 378.8 L 450.1 367.1 L 458.8 373.3 L 464.5 371.2 L 488.8 370.6 L 492.6 373 L 513 375.4 L 521.1 374.2 L 526.3 382.1 L 536.1 378.2 L 551.2 353.2 L 570.9 342.5 L 631.6 333.3 L 648 372.6 L 654.9 389.3 Z",
    labelX: 530,
    labelY: 425,
    starX: 485,
    starY: 470, // Aden
    badgeX: 555,
    badgeY: 405,
    count: 2,
  },
];

export function RegionMap() {
  const { messages: m } = useLocale();
  const [hoverId, setHoverId] = useState<CountryId | null>(null);

  const hovered = hoverId
    ? REGION_COUNTRIES.find((c) => c.id === hoverId) ?? null
    : null;

  return (
    <div className="relative mx-auto w-full max-w-2xl">
      <svg
        viewBox="40 10 770 490"
        className="relative block h-auto w-full"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={m.landing.coverageTitle}
      >
        {/* One <clipPath> per country, containing the country's outline (and
            any disconnected pieces such as Bahrain's smaller islands or
            Oman's Musandam exclave). The clip is applied to the <image> below
            so each flag is masked to the country shape.

            We also define a single shared filter that desaturates the flag,
            shifts it toward brand-blue, and softly blurs it — used by every
            flag <image> so the map reads as a unified blue coverage layer
            rather than 8 distinct national flags. */}
        <defs>
          {REGION_COUNTRIES.map((c) => (
            <clipPath key={`clip-${c.id}`} id={`clip-${c.id}`}>
              <path d={c.path} />
              {c.extraPaths?.map((extra, i) => (
                <path key={`${c.id}-clip-extra-${i}`} d={extra} />
              ))}
            </clipPath>
          ))}
          <filter
            id="flag-blue-blur"
            x="-10%"
            y="-10%"
            width="120%"
            height="120%"
            colorInterpolationFilters="sRGB"
          >
            {/* Lightly soften the flag details — just enough that hard edges
                between flag stripes don't look harsh against the country
                outlines, but the flag colours stay readable. */}
            <feGaussianBlur stdDeviation="1.2" result="blurred" />
            {/* Desaturate to grayscale, then bias the result toward blue.
                Output channel = matrix row · (R, G, B, A, 1). */}
            <feColorMatrix
              type="matrix"
              in="blurred"
              values="0.18 0.18 0.18 0 0.05
                      0.22 0.22 0.22 0 0.18
                      0.45 0.45 0.45 0 0.40
                      0    0    0    1 0"
              result="tinted"
            />
            {/* Clip the filtered result back to the original country shapes
                so no rectangular fringe leaks outside the clip paths. */}
            <feComposite in="tinted" in2="SourceGraphic" operator="in" />
          </filter>
        </defs>

        {/* Country flags: each <image> is sized to its country's bounding box
            and clipped to the country shape. preserveAspectRatio="xMidYMid
            slice" makes the flag scale to cover the bbox (cropping overflow)
            so the entire country interior is filled with flag colour. The
            shared `flag-blue-blur` filter blurs and tints them blue. */}
        <g filter="url(#flag-blue-blur)">
          {REGION_COUNTRIES.map((c) => {
            const bbox = pathBoundingBox(c.path, ...(c.extraPaths ?? []));
            return (
              <g key={`flag-${c.id}`} clipPath={`url(#clip-${c.id})`}>
                <image
                  href={`/flags/${c.id}.png`}
                  x={bbox.x}
                  y={bbox.y}
                  width={bbox.width}
                  height={bbox.height}
                  preserveAspectRatio="xMidYMid slice"
                />
              </g>
            );
          })}
        </g>

        {/* Country borders + hover/click hit area. Drawn after the flag images
            so the yellow outline sits on top, and rendered with fill="none" so
            the flag underneath remains visible. Stroke colour matches the
            brand yellow used elsewhere on the map. */}
        <g>
          {REGION_COUNTRIES.map((c) => {
            const isActive = hoverId === c.id;
            return (
              <g key={`border-${c.id}`}>
                <path
                  d={c.path}
                  className="cursor-pointer outline-none transition-all duration-200"
                  fill="transparent"
                  stroke="#fbcb3b"
                  strokeWidth={isActive ? 3.2 : 2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  onMouseEnter={() => setHoverId(c.id)}
                  onMouseLeave={() =>
                    setHoverId((id) => (id === c.id ? null : id))
                  }
                  onClick={() => setHoverId((id) => (id === c.id ? null : c.id))}
                  onFocus={() => setHoverId(c.id)}
                  onBlur={() =>
                    setHoverId((id) => (id === c.id ? null : id))
                  }
                  tabIndex={0}
                >
                  <title>{m.landing[c.nameKey]}</title>
                </path>
                {c.extraPaths?.map((extra, i) => (
                  <path
                    key={`${c.id}-border-extra-${i}`}
                    d={extra}
                    fill="none"
                    stroke="#fbcb3b"
                    strokeWidth={isActive ? 3.2 : 2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    pointerEvents="none"
                  />
                ))}
              </g>
            );
          })}
        </g>

      </svg>

      {/* Hover details / fallback summary (sits below the map on the page bg) */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-brand-dark">
        <div className="flex items-center gap-2">
          <Star className="h-4 w-4 text-brand-orange" aria-hidden />
          <span className="font-semibold">
            {hovered
              ? m.landing[hovered.nameKey]
              : m.landing.coverageKicker}
          </span>
        </div>
        {hovered && (
          <span className="rounded-full bg-brand-dark/10 px-3 py-1 text-xs font-medium">
            {hovered.isHq ? (
              <span className="inline-flex items-center gap-1">
                <HomeIcon className="h-3.5 w-3.5" aria-hidden />{" "}
                {m.landing.coverageHq}
              </span>
            ) : (
              m.landing[hovered.nameKey]
            )}
          </span>
        )}
      </div>
    </div>
  );
}
