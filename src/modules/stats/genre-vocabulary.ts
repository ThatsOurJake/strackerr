import { seededRandom, seededShuffle } from "./seeded-random";
import type { WrappedSeriesKey } from "./wrapped.calculations";

// Provider genre names (lowercased) mapped onto one shared vocabulary so genres line up across media types:
// TMDB TV's "Sci-Fi & Fantasy", TMDB film's "Science Fiction", IGDB's "Science fiction" theme, and BGG's
// "Space Exploration" all become "Sci-Fi". An empty list drops a genre that says nothing about taste.
const CANONICAL_GENRES: Record<string, string[]> = {
  // TMDB (film + TV) and AniList
  "action & adventure": ["Action", "Adventure"],
  "sci-fi & fantasy": ["Sci-Fi", "Fantasy"],
  "science fiction": ["Sci-Fi"],
  "sci-fi": ["Sci-Fi"],
  "war & politics": ["War"],
  "tv movie": [],
  kids: ["Family"],
  soap: ["Drama"],
  talk: ["Talk Show"],
  news: ["Documentary"],
  ecchi: [],
  hentai: [],
  "mahou shoujo": ["Fantasy"],
  mecha: ["Sci-Fi"],
  psychological: ["Thriller"],
  supernatural: ["Fantasy"],
  sport: ["Sports"],
  // IGDB genres and themes
  "point-and-click": ["Adventure"],
  platform: ["Platformer"],
  "real time strategy (rts)": ["Strategy"],
  "turn-based strategy (tbs)": ["Strategy"],
  "4x (explore, expand, exploit, and exterminate)": ["Strategy"],
  tactical: ["Strategy"],
  moba: ["Strategy"],
  "role-playing (rpg)": ["RPG"],
  simulator: ["Simulation"],
  business: ["Simulation"],
  "hack and slash/beat 'em up": ["Action"],
  "quiz/trivia": ["Party"],
  pinball: ["Arcade"],
  "card & board game": ["Card Game"],
  historical: ["History"],
  warfare: ["War"],
  "non-fiction": ["Documentary"],
  "open world": ["Open World"],
  erotic: [],
  // BoardGameGeek categories
  "abstract strategy": ["Strategy"],
  "action / dexterity": ["Action"],
  wargame: ["Strategy"],
  economic: ["Strategy"],
  civilization: ["Strategy"],
  "territory building": ["Strategy"],
  "city building": ["Strategy"],
  "party game": ["Party"],
  bluffing: ["Party"],
  trivia: ["Party"],
  "word game": ["Party"],
  deduction: ["Mystery"],
  "murder / mystery": ["Mystery"],
  humor: ["Comedy"],
  "children's game": ["Family"],
  "space exploration": ["Sci-Fi"],
  zombies: ["Horror"],
  mythology: ["Fantasy"],
  exploration: ["Adventure"],
  ancient: ["History"],
  medieval: ["History"],
  renaissance: ["History"],
  "age of reason": ["History"],
  "world war i": ["War"],
  "world war ii": ["War"],
  "modern warfare": ["War"],
  "expansion for base-game": [],
  "fan expansion": [],
  "collectible components": [],
  "game system": [],
  "print & play": [],
  "mature / adult": [],
  miniatures: [],
  "movies / tv / radio theme": [],
  "video game theme": [],
  "novel-based": [],
  book: [],
  "comic book / strip": [],
};

// MusicBrainz has thousands of fine-grained genres; group them into families. First match wins, so more
// specific families come before broader ones (e.g. "pop punk" is Punk, "synth-pop" is Pop).
const MUSIC_FAMILIES: Array<[RegExp, string]> = [
  [/metal/, "Metal"],
  [/punk|emo\b|hardcore/, "Punk"],
  [/hip[- ]?hop|\brap\b|trap|grime|drill/, "Hip-Hop"],
  [/jazz|swing|bebop/, "Jazz"],
  [/classical|orchestral|baroque|opera|symphon|chamber/, "Classical"],
  [/soundtrack|score|musical/, "Soundtrack"],
  [/country|bluegrass|americana/, "Country"],
  [/blues/, "Blues"],
  [/gospel|christian|worship/, "Gospel"],
  [/folk|singer-songwriter|acoustic/, "Folk"],
  [/r&b|rnb|soul|funk|motown|disco/, "R&B & Soul"],
  [/reggae|\bska\b|dancehall|\bdub\b/, "Reggae"],
  [/latin|reggaeton|salsa|bossa|samba/, "Latin"],
  [/k-pop/, "K-Pop"],
  [/j-pop|j-rock|anime/, "J-Pop"],
  [/pop/, "Pop"],
  [/rock|grunge|shoegaze/, "Rock"],
  [/ambient|chill|lo-?fi|downtempo|new age/, "Chill"],
  [/electro|house|techno|trance|edm|dubstep|drum and bass|garage|synth|idm|trip[- ]hop|breakbeat|jungle|dance/, "Electronic"],
  [/indie|alternative/, "Indie"],
];

// Providers file some genre-like themes as keywords rather than genres (TMDB's "boys' love (bl)", "lgbt",
// "gay romance"; AniList's "Boys' Love" tag; IGDB's "lgbtq+"). These keywords are promoted to genres. Patterns
// rather than exact names, so new keyword variants are picked up without code changes.
const PROMOTED_KEYWORD_EXCLUSIONS = /pretending to be gay/;
const PROMOTED_KEYWORDS: Array<[RegExp, string]> = [
  [/\bboys'? ?love\b|\(bl\)|\byaoi\b|shou?nen[- ]ai/, "Boys' Love"],
  [/\bgirls'? ?love\b|\(gl\)|\byuri\b|shou?jo[- ]ai/, "Girls' Love"],
  [
    /\blgbt|\bgay\b|lesbian|bisexual|transgender|\btrans\b|non-?binary|queer|homosexual|sapphic|coming out|^drag$|\bdrag (queen|king|race|club)/,
    "LGBTQ+",
  ],
];

export const promotedKeywordGenre = (rawName: string): string | null => {
  const key = rawName.trim().toLowerCase();
  if (!key || PROMOTED_KEYWORD_EXCLUSIONS.test(key)) {
    return null;
  }
  return PROMOTED_KEYWORDS.find(([pattern]) => pattern.test(key))?.[1] ?? null;
};

const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to"]);

const titleCase = (value: string): string =>
  value
    .split(" ")
    .map((word, index) =>
      index > 0 && SMALL_WORDS.has(word.toLowerCase())
        ? word.toLowerCase()
        : word.replace(/(^|[/-])(\p{L})/gu, (_, separator: string, letter: string) => `${separator}${letter.toUpperCase()}`))
    .join(" ");

export const canonicalGenres = (rawName: string, series: WrappedSeriesKey): string[] => {
  const name = rawName.trim().replace(/\s+/g, " ");
  const key = name.toLowerCase();
  if (!key) {
    return [];
  }
  if (series === "music") {
    const family = MUSIC_FAMILIES.find(([pattern]) => pattern.test(key));
    return [family ? family[1] : titleCase(name)];
  }
  return CANONICAL_GENRES[key] ?? [titleCase(name)];
};

// Genres for one provider tag link: official genres map onto the shared vocabulary, and keywords only count
// when they are a promoted genre-like theme.
export const genresForProviderTag = (rawName: string, isGenre: boolean, series: WrappedSeriesKey): string[] => {
  if (isGenre) {
    return canonicalGenres(rawName, series);
  }
  const promoted = promotedKeywordGenre(rawName);
  return promoted ? [promoted] : [];
};

// Lucide icon per canonical genre; anything unmapped falls back to a plain tag.
const GENRE_ICONS: Record<string, string> = {
  // Screen
  Action: "zap",
  Adventure: "compass",
  Animation: "palette",
  Comedy: "laugh",
  Crime: "fingerprint",
  Documentary: "video",
  Drama: "drama",
  Family: "users",
  Fantasy: "wand-sparkles",
  History: "landmark",
  Horror: "skull",
  Music: "music",
  Mystery: "search",
  Romance: "heart",
  "Sci-Fi": "rocket",
  Thriller: "eye",
  War: "swords",
  Western: "mountain-snow",
  Reality: "camera",
  "Talk Show": "mic",
  "Slice of Life": "coffee",
  Sports: "trophy",
  Supernatural: "ghost",
  // Themes promoted from tags
  "LGBTQ+": "rainbow",
  "Boys' Love": "heart-handshake",
  "Girls' Love": "flower-2",
  // Games
  RPG: "sword",
  Strategy: "brain",
  Puzzle: "puzzle",
  Platformer: "footprints",
  Shooter: "crosshair",
  Racing: "car",
  Fighting: "hand-fist",
  Simulation: "factory",
  Arcade: "joystick",
  Indie: "sprout",
  Party: "party-popper",
  "Card Game": "spade",
  "Visual Novel": "book-open",
  Survival: "tent",
  Stealth: "eye-off",
  "Open World": "map",
  Sandbox: "shovel",
  Educational: "graduation-cap",
  // Board games
  Dice: "dice-5",
  Animals: "paw-print",
  Farming: "tractor",
  Trains: "train-front",
  Nautical: "anchor",
  Medieval: "castle",
  // Music families
  Pop: "mic-vocal",
  Rock: "guitar",
  Metal: "flame",
  Punk: "zap",
  "Hip-Hop": "mic",
  Jazz: "piano",
  Classical: "piano",
  Electronic: "audio-waveform",
  Chill: "cloud",
  Folk: "trees",
  Country: "wheat",
  "R&B & Soul": "heart-pulse",
  Reggae: "sun",
  Latin: "flame",
  "K-Pop": "star",
  "J-Pop": "star",
  Soundtrack: "clapperboard",
  Blues: "guitar",
  Gospel: "church",
};

export const genreIcon = (name: string): string => GENRE_ICONS[name] ?? "tag";

export interface ItemGenre {
  name: string;
  icon: string;
  // Provider tags this canonical genre came from, e.g. "Sci-Fi & Fantasy".
  from: string[];
  isMain: boolean;
  isProviderMain: boolean;
}

export interface ItemGenreTagLink {
  label: string;
  isGenre: boolean;
  genreRank: number | null;
  source: string;
}

export interface ResolvedItemGenres {
  main: string | null;
  mainSource: "user" | "provider" | null;
  providerMain: string | null;
  subgenres: string[];
  // Main genre first, then subgenres A–Z.
  all: ItemGenre[];
}

// An item's genres from its provider tags (manual tags never count). The main genre is the user's pick when it
// is still one of the item's genres, otherwise the provider's first-listed genre. Every other genre, including
// promoted keyword themes such as LGBTQ+, is a subgenre.
export const resolveItemGenres = (
  links: readonly ItemGenreTagLink[],
  series: WrappedSeriesKey,
  userMainGenre: string | null,
): ResolvedItemGenres => {
  const providerLinks = links.filter((link) => link.source === "PROVIDER");
  const from = new Map<string, string[]>();
  for (const link of providerLinks) {
    for (const name of genresForProviderTag(link.label, link.isGenre, series)) {
      const sources = from.get(name) ?? [];
      if (!sources.includes(link.label)) {
        sources.push(link.label);
      }
      from.set(name, sources);
    }
  }

  const providerMain = providerLinks
    .filter((link) => link.isGenre)
    .sort((left, right) =>
      (left.genreRank ?? Number.MAX_SAFE_INTEGER) - (right.genreRank ?? Number.MAX_SAFE_INTEGER)
      || left.label.localeCompare(right.label))
    .map((link) => canonicalGenres(link.label, series)[0])
    .find((name): name is string => Boolean(name)) ?? null;
  const userMain = userMainGenre && from.has(userMainGenre) ? userMainGenre : null;
  const main = userMain ?? providerMain;
  const subgenres = [...from.keys()].filter((name) => name !== main).sort((left, right) => left.localeCompare(right));

  return {
    main,
    mainSource: userMain ? "user" : providerMain ? "provider" : null,
    providerMain,
    subgenres,
    all: [...(main ? [main] : []), ...subgenres].map((name) => ({
      name,
      icon: genreIcon(name),
      from: from.get(name) ?? [],
      isMain: name === main,
      isProviderMain: name === providerMain,
    })),
  };
};

// The genres shown on an item page: the main genre plus up to four subgenres, picked with the item id as the seed
// so the same subgenres show every time.
export const pickDisplayGenres = (genres: ResolvedItemGenres, seed: string, maxSubgenres = 4): ItemGenre[] => {
  const picked = new Set(seededShuffle(genres.subgenres, seededRandom(`genres:${seed}`)).slice(0, maxSubgenres));
  return genres.all.filter((genre) => genre.isMain || picked.has(genre.name));
};
