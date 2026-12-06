import type { WrappedSeriesKey } from "../modules/stats/wrapped.calculations";
import { seededRandom, seededShuffle } from "../modules/stats/seeded-random";

export interface AccentClasses {
  block: string;
  text: string;
  fill: string;
  border: string;
  fallback: string;
  badge: string;
}

// Full class strings live here (not interpolated in templates) so Tailwind's content scan generates them.
const ACCENT_CLASSES: Record<WrappedSeriesKey, AccentClasses> = {
  movie: {
    block: "bg-type-movie text-black",
    text: "text-type-movie",
    fill: "bg-type-movie",
    border: "border-type-movie",
    fallback: "bg-type-movie/20 text-type-movie",
    badge: "border-type-movie/40 bg-type-movie/15 text-type-movie",
  },
  tv: {
    block: "bg-type-tv text-black",
    text: "text-type-tv",
    fill: "bg-type-tv",
    border: "border-type-tv",
    fallback: "bg-type-tv/20 text-type-tv",
    badge: "border-type-tv/40 bg-type-tv/15 text-type-tv",
  },
  game: {
    block: "bg-type-game text-black",
    text: "text-type-game",
    fill: "bg-type-game",
    border: "border-type-game",
    fallback: "bg-type-game/20 text-type-game",
    badge: "border-type-game/40 bg-type-game/15 text-type-game",
  },
  boardgame: {
    block: "bg-type-boardgame text-black",
    text: "text-type-boardgame",
    fill: "bg-type-boardgame",
    border: "border-type-boardgame",
    fallback: "bg-type-boardgame/20 text-type-boardgame",
    badge: "border-type-boardgame/40 bg-type-boardgame/15 text-type-boardgame",
  },
  music: {
    block: "bg-type-music text-black",
    text: "text-type-music",
    fill: "bg-type-music",
    border: "border-type-music",
    fallback: "bg-type-music/20 text-type-music",
    badge: "border-type-music/40 bg-type-music/15 text-type-music",
  },
};

const ACCENT_KEYS: WrappedSeriesKey[] = ["movie", "tv", "game", "boardgame", "music"];

export const accentClasses = (accent: string): AccentClasses =>
  ACCENT_CLASSES[accent as WrappedSeriesKey] ?? ACCENT_CLASSES.movie;

export type WrappedShapeKind = "circle" | "ring" | "square" | "arch" | "pill" | "squiggle" | "dots";

export interface WrappedShape {
  kind: WrappedShapeKind;
  className: string;
  style: string;
  // Rotated bounding box in em, relative to the cluster; used to guarantee shapes never overlap.
  bounds: { left: number; top: number; right: number; bottom: number };
}

export interface WrappedShapeCluster {
  position: string;
  shapes: WrappedShape[];
}

export interface WrappedTheme {
  hero: AccentClasses;
  highlight: AccentClasses;
  outro: AccentClasses;
  heroCluster: WrappedShapeCluster;
  outroCluster: WrappedShapeCluster;
}

const shuffle = seededShuffle;

const pick = <T>(items: readonly T[], random: () => number): T => items[Math.floor(random() * items.length)];

// Shapes live in a 14em x 9em frame pinned to the block's top-right corner. They may bleed past the top and right
// edges (cropped by the block) but never past the left or bottom, which keeps them clear of the copy.
export const SHAPE_FRAME = { width: 14, height: 9 } as const;

type ShapeRole = "big" | "medium" | "small" | "line";

interface CompositionSlot {
  role: ShapeRole;
  x: number;
  y: number;
}

// Hand-composed layouts (slot centres in em); the theme picks one per block and fills its slots procedurally.
const COMPOSITIONS: CompositionSlot[][] = [
  [
    { role: "big", x: 12.5, y: 1.5 },
    { role: "medium", x: 6.5, y: 3 },
    { role: "line", x: 9.5, y: 7.2 },
    { role: "small", x: 3, y: 7 },
  ],
  [
    { role: "big", x: 11, y: 6 },
    { role: "medium", x: 12.5, y: 0.8 },
    { role: "line", x: 5, y: 2 },
    { role: "small", x: 6, y: 6.5 },
  ],
  [
    { role: "big", x: 14, y: 4 },
    { role: "medium", x: 7.5, y: 1.8 },
    { role: "small", x: 8.5, y: 6.5 },
    { role: "line", x: 3.2, y: 5.4 },
  ],
  [
    { role: "line", x: 10, y: 0.9 },
    { role: "big", x: 11.8, y: 5.9 },
    { role: "medium", x: 5, y: 4 },
    { role: "small", x: 7.5, y: 7.8 },
  ],
];

const ROLE_KINDS: Record<ShapeRole, WrappedShapeKind[]> = {
  big: ["circle", "ring", "arch", "square"],
  medium: ["circle", "ring", "square", "dots", "arch"],
  small: ["circle", "square", "ring"],
  line: ["squiggle", "squiggle", "pill"],
};

const RING_BORDERS: Record<ShapeRole, string> = {
  big: "border-[1.1em]",
  medium: "border-[0.55em]",
  small: "border-[0.35em]",
  line: "border-[0.35em]",
};

const shapeGeometry = (role: ShapeRole, kind: WrappedShapeKind, random: () => number) => {
  if (role === "line") {
    return { width: 5, height: kind === "pill" ? 1.8 : 2, rotate: Math.round(-10 + random() * 20) };
  }
  const size = role === "big" ? 6 : role === "medium" ? 3.2 : 1.6;
  if (kind === "arch") {
    return { width: size, height: size / 2, rotate: pick([0, 90, 180, 270], random) };
  }
  if (kind === "square") {
    return { width: size * 0.83, height: size * 0.83, rotate: Math.round(-12 + random() * 24) };
  }
  return { width: size, height: size, rotate: 0 };
};

const shapeClass = (role: ShapeRole, kind: WrappedShapeKind, colour: AccentClasses): string => {
  switch (kind) {
    case "ring":
      return `rounded-full ${RING_BORDERS[role]} ${colour.border}`;
    case "square":
      return `${role === "big" ? "rounded-2xl" : "rounded-lg"} ${colour.fill}`;
    case "arch":
      return `rounded-t-full ${colour.fill}`;
    case "squiggle":
    case "dots":
      return colour.text;
    default:
      return `rounded-full ${colour.fill}`;
  }
};

// Only bright accents are used (never black or the block's own colour), one colour per slot.
const buildShapeCluster = (
  random: () => number,
  composition: CompositionSlot[],
  colours: AccentClasses[],
): WrappedShapeCluster => {
  const slotColours = shuffle(colours, random);
  const shapes = composition.map((slot, index): WrappedShape => {
    const kind = pick(ROLE_KINDS[slot.role], random);
    const { width, height, rotate } = shapeGeometry(slot.role, kind, random);
    const radians = (rotate * Math.PI) / 180;
    const boxWidth = Math.abs(width * Math.cos(radians)) + Math.abs(height * Math.sin(radians));
    const boxHeight = Math.abs(width * Math.sin(radians)) + Math.abs(height * Math.cos(radians));
    return {
      kind,
      className: shapeClass(slot.role, kind, slotColours[index % slotColours.length]),
      style: `left: ${(slot.x - width / 2).toFixed(2)}em; top: ${(slot.y - height / 2).toFixed(2)}em; width: ${width.toFixed(2)}em; height: ${height.toFixed(2)}em; transform: rotate(${rotate}deg);`,
      bounds: {
        left: slot.x - boxWidth / 2,
        top: slot.y - boxHeight / 2,
        right: slot.x + boxWidth / 2,
        bottom: slot.y + boxHeight / 2,
      },
    };
  });
  return { position: "right-0 top-0", shapes };
};

export const buildWrappedTheme = (year: number): WrappedTheme => {
  const random = seededRandom(`strackerr-wrapped-${year}`);
  // The hero colour steps through the accents by year so neighbouring years never share a colour.
  const heroKey = ACCENT_KEYS[((year % ACCENT_KEYS.length) + ACCENT_KEYS.length) % ACCENT_KEYS.length];
  const palette = [heroKey, ...shuffle(ACCENT_KEYS.filter((key) => key !== heroKey), random)];
  const colour = (key: WrappedSeriesKey) => ACCENT_CLASSES[key];
  const [heroComposition, outroComposition] = shuffle(COMPOSITIONS, random);

  return {
    hero: colour(palette[0]),
    highlight: colour(palette[1]),
    outro: colour(palette[2]),
    heroCluster: buildShapeCluster(random, heroComposition, palette.slice(1).map(colour)),
    outroCluster: buildShapeCluster(
      random,
      outroComposition,
      palette.filter((key) => key !== palette[2]).map(colour),
    ),
  };
};
