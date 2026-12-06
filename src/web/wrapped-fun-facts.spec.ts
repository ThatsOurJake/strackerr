import { funFact } from "./wrapped-fun-facts";

const factsAcrossYears = (minutes: number) =>
  Array.from({ length: 101 }, (_, index) => funFact(minutes, 2000 + index));

describe("wrapped fun facts", () => {
  it("uses a story-themed fallback before the first full reference fits", () => {
    expect(funFact(0, 2026)).toBe("The credits haven't rolled yet—there are plenty more stories in your year.");
    expect(funFact(20.99, 2026)).toBe("The credits haven't rolled yet—there are plenty more stories in your year.");
    expect(funFact(21, 2026)).toBe("That's about 1 replay of Queen's 1985 Live Aid set. Your living room is Wembley now.");
  });

  it.each([
    { minutes: 21, phrase: "Queen's 1985 Live Aid set" },
    { minutes: 22, phrase: "Sacred Heart" },
    { minutes: 64, phrase: "The Eleventh Hour" },
    { minutes: 104, phrase: "BTS: Yet to Come in Cinemas" },
    { minutes: 115, phrase: "E.T." },
    { minutes: 116, phrase: "Marty" },
    { minutes: 127, phrase: "Jurassic Park" },
    { minutes: 137, phrase: "Homecoming concert film" },
    { minutes: 168, phrase: "Eras Tour concert film" },
    { minutes: 180, phrase: "Renaissance World Tour" },
    { minutes: 343, phrase: "whole Back to the Future trilogy" },
    { minutes: 371, phrase: "first four Shrek films" },
    { minutes: 379, phrase: "original Star Wars trilogy" },
    { minutes: 727, phrase: "extended Lord of the Rings trilogy" },
    { minutes: 1260, phrase: "all six extended Hobbit and Lord of the Rings films" },
    { minutes: 8601, phrase: "Doctor Who (2005–2022)" },
  ])("unlocks $phrase at its runtime", ({ minutes, phrase }) => {
    expect(factsAcrossYears(minutes - 0.01).some((fact) => fact.includes(phrase))).toBe(false);
    expect(factsAcrossYears(minutes).some((fact) => fact.includes(phrase))).toBe(true);
  });

  it("stays stable by year and counts only complete Doctor Who marathons", () => {
    const year = Array.from({ length: 101 }, (_, index) => 2000 + index)
      .find((candidateYear) => funFact(8601, candidateYear).includes("Doctor Who (2005–2022)"));
    if (year === undefined) {
      throw new Error("Expected at least one year to select the Doctor Who marathon");
    }
    const original = funFact(8601, year);
    expect(funFact(8601, year)).toBe(original);
    expect(funFact(17201.99, year)).toBe(original);
    expect(original).toContain("1 complete trip");
    expect(original).toContain("from Eccleston to Whittaker, full-length specials included");
    expect(funFact(17202, year)).toContain("2 complete trips");
    expect(original).not.toMatch(/Gatwa|Starship UK/);
  });
});
