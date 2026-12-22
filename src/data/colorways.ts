/**
 * colorways.ts — the Spark Lens colorways: six colours each, sampled from
 * Nextcloud 07_assets/motion/brand/colorways.png (the Figma "Spark_Design" export).
 *
 * Used by: scripts/spark-lens.ts (tints photos into a colorway) and the event
 *   pages (an event's accent colours). Purple (P1 Nightshade) is Maker Night only.
 * Order is as in the source chart; spark-lens sorts by brightness itself.
 */
export const COLORWAYS = {
  P1: { name: "Nightshade", colors: ["#0a0711", "#221643", "#43287c", "#7049c4", "#ae93ee", "#f6f2ff"] },
  P5: { name: "Acid Rain", colors: ["#0a0711", "#221643", "#43287c", "#7049c4", "#ae93ee", "#d7ff3a"] },
  P8: { name: "Paper Moon", colors: ["#d6c8f4", "#b49deb", "#8b68d8", "#6a3fb5", "#432379", "#150e26"] },
  P10: { name: "P1 Green", colors: ["#030803", "#06240c", "#0e5a1e", "#1fa83a", "#5cff6e", "#d8ffd8"] },
  P11: { name: "Cherenkov", colors: ["#02030a", "#051238", "#0a2fa0", "#1f6bff", "#6fd0ff", "#e8fbff"] },
  P12: { name: "Blacklight", colors: ["#0b0418", "#2a0b52", "#5a12a8", "#b01cff", "#ff4fd8", "#ffe6fa"] },
  P13: { name: "Holofoil", colors: ["#07060c", "#14215a", "#1c5a8c", "#2fb5a8", "#b8f07a", "#fff2fb"] },
  P14: { name: "Totality", colors: ["#050505", "#1a1408", "#4a3610", "#a87a1c", "#f2c14e", "#fff6da"] },
  P15: { name: "Cyanotype", colors: ["#0f2a6e", "#173a8a", "#2450a8", "#4f7fd0", "#a9c6f2", "#f4f8ff"] },
  P16: { name: "Fluo Pink", colors: ["#ffd9ec", "#ff9fd2", "#ff48b0", "#3255a4", "#1b2a6b", "#0d1030"] },
  P17: { name: "Signal Flare", colors: ["#07080f", "#0b2a8f", "#0047ff", "#ff5a1f", "#ffb000", "#fff4d6"] },
  P18: { name: "Molten", colors: ["#0a0302", "#3a0a05", "#9e1b0a", "#ff4a12", "#ffb21f", "#fff3c4"] },
  P19: { name: "Cherry Bomb", colors: ["#1a0003", "#5c0010", "#d1002c", "#ff3b5c", "#c8ff00", "#f4ffd0"] },
  P20: { name: "IKB 191", colors: ["#000833", "#001a8c", "#002fa7", "#3d6bff", "#ffe500", "#fffbe0"] },
  P21: { name: "Mint Condition", colors: ["#d8fff0", "#9ff5d6", "#3fd9b0", "#ff3d5a", "#b0122e", "#2a0510"] },
  P22: { name: "Safety Orange", colors: ["#ffe3cc", "#ffb27a", "#ff6a1f", "#1f4fd1", "#0e2a80", "#07122e"] },
  P23: { name: "Absolute Zero", colors: ["#f2fbff", "#bdebff", "#5cc8ff", "#0a84ff", "#003c99", "#001233"] },
  P24: { name: "Hazard", colors: ["#fff36b", "#ffd21f", "#ff8a00", "#e0101e", "#5a0008", "#120003"] },
  P25: { name: "Afterhours", colors: ["#050508", "#08233a", "#00a8c8", "#00f0ff", "#ff2e88", "#ffe8f2"] },
  // Monochrome (one hue, dark to pale), made for the event photos so each event
  // has its own colour, like P1 (Maker Night), P10 (Home Server) and P15 (Thursdays).
  P26: { name: "Ember", colors: ["#140600", "#3f1500", "#8a3300", "#f06a10", "#ffb070", "#fff1e6"] },
  P27: { name: "Fuchsia", colors: ["#16020c", "#44052b", "#830f56", "#db2593", "#ff98ca", "#ffeef5"] },
  P28: { name: "Verdigris", colors: ["#000c0b", "#012b29", "#025653", "#0a938e", "#02d9d1", "#d6fdf9"] },
} as const;

export type ColorwayId = keyof typeof COLORWAYS;
export const COLORWAY_IDS = Object.keys(COLORWAYS) as [ColorwayId, ...ColorwayId[]];
