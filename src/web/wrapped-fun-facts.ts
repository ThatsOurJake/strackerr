import { seededRandom, seededShuffle } from "../modules/stats/seeded-random";
import { plural } from "./wrapped-utils";

// Runtime sources and edition assumptions are documented in FEA-030.
const FUN_FACTS = [
  {
    runtimeMinutes: 115,
    describe: (count: number) =>
      `E.T. could phone home ${plural(count, "time")} in the time you've spent watching.`,
  },
  {
    runtimeMinutes: 127,
    describe: (count: number) =>
      `You could make ${plural(count, "visit")} to Jurassic Park—hope the fences are working.`,
  },
  {
    runtimeMinutes: 116,
    describe: (count: number) =>
      `Marty could make ${plural(count, "trip")} back to the future in that time. Great Scott!`,
  },
  {
    runtimeMinutes: 64,
    describe: (count: number) =>
      `That's enough time to watch Doctor Who's "The Eleventh Hour" ${plural(count, "time")}.`,
  },
  {
    runtimeMinutes: 22,
    describe: (count: number) =>
      `That's about ${plural(count, "Scrubs episode")} at Sacred Heart—JD's inner monologue not included.`,
  },
  {
    runtimeMinutes: 180,
    describe: (count: number) =>
      `You had enough time to catch about ${plural(count, "Beyoncé Renaissance World Tour show")}. Cue the outfit changes.`,
  },
  {
    runtimeMinutes: 727,
    describe: (count: number) =>
      `That's enough time to watch the extended Lord of the Rings trilogy ${plural(count, "time")} back to back.`,
  },
  {
    runtimeMinutes: 116 + 108 + 119,
    describe: (count: number) =>
      `You could watch the whole Back to the Future trilogy ${plural(count, "time")}. No plutonium required.`,
  },
  {
    runtimeMinutes: 1260,
    describe: (count: number) =>
      `That's about ${plural(count, "complete adventure")} through all six extended Hobbit and Lord of the Rings films. Pack second breakfast.`,
  },
  {
    runtimeMinutes: 121 + 127 + 131,
    describe: (count: number) =>
      `That's about ${plural(count, "marathon")} of the original Star Wars trilogy. From farm boy to Jedi, without leaving the sofa.`,
  },
  {
    runtimeMinutes: 91 + 93 + 93 + 94,
    describe: (count: number) =>
      `You could watch the first four Shrek films ${plural(count, "time")}. That's a lot of layers.`,
  },
  {
    runtimeMinutes: 8601,
    describe: (count: number) =>
      `That's about ${plural(count, "complete trip")} through Doctor Who (2005–2022), from Eccleston to Whittaker, full-length specials included. The TARDIS deserves a rest.`,
  },
  {
    runtimeMinutes: 137,
    describe: (count: number) =>
      `You could watch Beyoncé's Homecoming concert film ${plural(count, "time")}. Bring your own marching band.`,
  },
  {
    runtimeMinutes: 104,
    describe: (count: number) =>
      `That's ${plural(count, "screening")} of BTS: Yet to Come in Cinemas. Busan is calling—light stick at the ready.`,
  },
  {
    runtimeMinutes: 168,
    describe: (count: number) =>
      `That's about ${plural(count, "screening")} of Taylor Swift's Eras Tour concert film (the theatrical cut). Friendship bracelets optional.`,
  },
  {
    runtimeMinutes: 21,
    describe: (count: number) =>
      `That's about ${plural(count, "replay")} of Queen's 1985 Live Aid set. Your living room is Wembley now.`,
  },
];

export const funFact = (minutes: number, year: number): string => {
  const eligibleFacts = FUN_FACTS.filter((fact) => minutes >= fact.runtimeMinutes);
  const [fact] = seededShuffle(eligibleFacts, seededRandom(`strackerr-wrapped-fun-fact-${year}`));
  return fact
    ? fact.describe(Math.floor(minutes / fact.runtimeMinutes))
    : "The credits haven't rolled yet—there are plenty more stories in your year.";
};
