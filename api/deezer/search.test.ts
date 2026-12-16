import { describe, expect, it } from "vitest";

import { buildDeezerUrl } from "./search";

describe("buildDeezerUrl allowlist", () => {
  it("builds the mixed track search by default", () => {
    expect(buildDeezerUrl({ q: "daft punk" })).toBe(
      "https://api.deezer.com/search?q=daft%20punk",
    );
    expect(buildDeezerUrl({ q: "daft punk", type: "all" })).toBe(
      "https://api.deezer.com/search?q=daft%20punk",
    );
  });

  it("uses advanced track syntax for the track filter", () => {
    expect(buildDeezerUrl({ q: "enjoy the silence", type: "track" })).toBe(
      "https://api.deezer.com/search?q=" +
        encodeURIComponent('track:"enjoy the silence"'),
    );
  });

  it("escapes quotes in the advanced track syntax", () => {
    expect(buildDeezerUrl({ q: 'say "hi"', type: "track" })).toBe(
      "https://api.deezer.com/search?q=" +
        encodeURIComponent('track:"say \\"hi\\""'),
    );
  });

  it("builds artist and album searches", () => {
    expect(buildDeezerUrl({ q: "daft punk", type: "artist" })).toBe(
      "https://api.deezer.com/search/artist?q=daft%20punk",
    );
    expect(buildDeezerUrl({ q: "discovery", type: "album" })).toBe(
      "https://api.deezer.com/search/album?q=discovery",
    );
  });

  it("builds artist top tracks and album tracklists", () => {
    expect(buildDeezerUrl({ artistId: "27" })).toBe(
      "https://api.deezer.com/artist/27/top?limit=50",
    );
    expect(buildDeezerUrl({ albumId: "302127" })).toBe(
      "https://api.deezer.com/album/302127/tracks?limit=100",
    );
  });

  it("builds a single-track lookup for favorite preview refresh", () => {
    expect(buildDeezerUrl({ trackId: "3135556" })).toBe(
      "https://api.deezer.com/track/3135556",
    );
    expect(buildDeezerUrl({ trackId: "../chart" })).toBeNull();
    expect(buildDeezerUrl({ trackId: "0" })).toBeNull();
  });

  it("builds the chart top tracks for the Home tab", () => {
    expect(buildDeezerUrl({ chart: "tracks" })).toBe(
      "https://api.deezer.com/chart/0/tracks?limit=50",
    );
    expect(buildDeezerUrl({ chart: "albums" })).toBeNull();
    expect(buildDeezerUrl({ chart: "../search" })).toBeNull();
  });

  it("rejects anything outside the allowlist", () => {
    expect(buildDeezerUrl({})).toBeNull();
    expect(buildDeezerUrl({ q: "   " })).toBeNull();
    expect(buildDeezerUrl({ q: "x", type: "playlist" })).toBeNull();
    expect(buildDeezerUrl({ q: ["a", "b"] })).toBeNull();
    expect(buildDeezerUrl({ artistId: "../chart" })).toBeNull();
    expect(buildDeezerUrl({ artistId: "27/top" })).toBeNull();
    expect(buildDeezerUrl({ albumId: "-1" })).toBeNull();
    expect(buildDeezerUrl({ albumId: "0" })).toBeNull();
    expect(buildDeezerUrl({ artistId: "1e9" })).toBeNull();
  });
});
