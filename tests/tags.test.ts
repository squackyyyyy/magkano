import { describe, expect, it } from "vitest";
import { sameTag, suggestTags } from "@/lib/tags";

describe("tags", () => {
  it("ignores case and extra spaces", () => {
    expect(sameTag(" siargao  TRIP", "Siargao trip")).toBe(true);
    expect(sameTag("Siargao", "Siargao trip")).toBe(false);
  });
  it("suggests recent tags, narrowed by what's typed", () => {
    const tags = ["Siargao trip", "Office", "Cebu trip", "d", "e", "f", "Gifts"];
    expect(suggestTags(tags, "")).toEqual(tags.slice(0, 6));
    expect(suggestTags(tags, "TRIP")).toEqual(["Siargao trip", "Cebu trip"]);
    expect(suggestTags(tags, "nothing like it")).toEqual([]);
  });
  it("keeps the picked tag among the suggestions", () => {
    const tags = ["a", "b", "c", "d", "e", "f", "Gifts"];
    expect(suggestTags(tags, "a")).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(suggestTags(tags, "gifts")).toEqual(["a", "b", "c", "d", "e", "Gifts"]);
  });
});
