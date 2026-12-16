import type { VercelRequest, VercelResponse } from "@vercel/node";

const DEEZER_API_BASE = "https://api.deezer.com";

/** Search kinds the proxy is willing to forward. */
const SEARCH_TYPES = new Set(["all", "track", "artist", "album"]);

type QueryParams = Record<string, string | string[] | undefined>;

const singleParam = (value: string | string[] | undefined) =>
  typeof value === "string" ? value : undefined;

/** Deezer ids are positive integers; anything else is rejected. */
const parseDeezerId = (value: string | undefined): number | null => {
  if (!value || !/^\d+$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

/** Escape a user query for Deezer's advanced `field:"..."` syntax. */
const escapeAdvancedQuery = (query: string) =>
  query.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

/**
 * Build the Deezer API URL for an allowlisted request, or return null
 * when the parameters do not describe one. The proxy only ever talks
 * to api.deezer.com search/artist/album paths built here, so it cannot
 * be used as an open proxy:
 *
 * - `?q=<query>`                 -> /search (mixed track search)
 * - `?q=<query>&type=track`      -> /search with track:"..." syntax
 * - `?q=<query>&type=artist`     -> /search/artist
 * - `?q=<query>&type=album`      -> /search/album
 * - `?artistId=<id>`             -> /artist/<id>/top
 * - `?albumId=<id>`              -> /album/<id>/tracks
 * - `?trackId=<id>`              -> /track/<id> (fresh preview URL
 *   for a locally stored favorite; preview URLs are signed)
 * - `?chart=tracks`              -> /chart/0/tracks (Home top tracks)
 */
export function buildDeezerUrl(params: QueryParams): string | null {
  const artistId = parseDeezerId(singleParam(params.artistId));
  if (params.artistId !== undefined) {
    return artistId
      ? `${DEEZER_API_BASE}/artist/${artistId}/top?limit=50`
      : null;
  }

  const albumId = parseDeezerId(singleParam(params.albumId));
  if (params.albumId !== undefined) {
    return albumId
      ? `${DEEZER_API_BASE}/album/${albumId}/tracks?limit=100`
      : null;
  }

  const trackId = parseDeezerId(singleParam(params.trackId));
  if (params.trackId !== undefined) {
    return trackId ? `${DEEZER_API_BASE}/track/${trackId}` : null;
  }

  if (params.chart !== undefined) {
    return singleParam(params.chart) === "tracks"
      ? `${DEEZER_API_BASE}/chart/0/tracks?limit=50`
      : null;
  }

  const q = singleParam(params.q)?.trim();
  if (!q) return null;

  const type = singleParam(params.type) ?? "all";
  if (!SEARCH_TYPES.has(type)) return null;

  switch (type) {
    case "artist":
      return `${DEEZER_API_BASE}/search/artist?q=${encodeURIComponent(q)}`;
    case "album":
      return `${DEEZER_API_BASE}/search/album?q=${encodeURIComponent(q)}`;
    case "track":
      return `${DEEZER_API_BASE}/search?q=${encodeURIComponent(
        `track:"${escapeAdvancedQuery(q)}"`,
      )}`;
    default:
      return `${DEEZER_API_BASE}/search?q=${encodeURIComponent(q)}`;
  }
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  const url = buildDeezerUrl(req.query);

  if (!url) {
    return res.status(400).json({ error: "Invalid search parameters" });
  }

  try {
    const response = await fetch(url);

    if (!response.ok) {
      return res.status(response.status).json({
        error: "Error fetching Deezer API",
      });
    }

    const data = await response.json();
    return res.status(200).json(data);
  } catch (error) {
    console.error("Deezer search failed", error);
    return res.status(500).json({
      error: "Internal server error",
    });
  }
}
