import type { DeezerTrack } from "@/types/deezer.types";

export async function searchTracks(
  query: string
): Promise<DeezerTrack[]> {
  if (!query) return [];

  const res = await fetch(
    `/deezer/search?q=${encodeURIComponent(query)}`
  );

  if (!res.ok) {
    throw new Error("Failed to fetch Deezer data");
  }

  const data = await res.json();
  return data.data;
}
