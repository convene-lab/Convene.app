import React from "react";
import type { PityBadge as Style } from "@/lib/theme";

const color = (pity: number) => (pity <= 30 ? "#398557" : pity <= 65 ? "#986E20" : "#D34242");
const textColor = (pity: number) => (pity <= 30 ? "#50B478" : pity <= 65 ? "#D9A54A" : "#E5605E");

/** Drawn as SVG so the number stays centred whatever the WebView's line metrics are. */
function Label({ pity, width, height, fill, size = 10.5 }: { pity: number; width: number; height: number; fill: string; size?: number }) {
  return (
    <text x={width / 2} y={height / 2} dy="0.355em" textAnchor="middle" fill={fill} fontSize={size} fontWeight={500} style={{ fontFamily: "var(--font-geist-sans)", fontVariantNumeric: "proportional-nums" }}>
      {pity}
    </text>
  );
}

export default function PityBadge({ pity, style }: { pity: number; style: Style }) {
  if (style === "text") {
    return (
      <svg data-pity-badge width={51} height={16} className="block mt-1" role="img" aria-label={`Pity ${pity}`}>
        <Label pity={pity} width={51} height={16} fill={textColor(pity)} size={12} />
      </svg>
    );
  }
  const pill = style === "pill";
  const width = pill ? 30 : 22;
  const height = pill ? 17 : 22;
  return (
    <svg
      data-pity-badge
      width={width}
      height={height}
      className={`absolute ${pill ? "left-1/2 -translate-x-1/2 -bottom-1.5" : "-bottom-1 -right-1"}`}
      role="img"
      aria-label={`Pity ${pity}`}
    >
      <rect x={1} y={1} width={width - 2} height={height - 2} rx={(height - 2) / 2} fill={color(pity)} stroke="hsl(var(--surface-2))" strokeWidth={2} />
      <Label pity={pity} width={width} height={height} fill="#fff" />
    </svg>
  );
}
