import { useQuery } from "@tanstack/react-query";

import {
  getAlbumTracks,
  getChartTracks,
  getArtistTopTracks,
  searchAlbums,
  searchArtists,
  searchTracks,
} from "@/services/deezer";
import type { DeezerAlbum, SearchFilter } from "@/types/deezer.types";

const STALE_TIME = 1000 * 60;

export function useSearchTracks(
  query: string,
  filter: Extract<SearchFilter, "all" | "track"> = "all",
  enabled = true,
) {
  return useQuery({
    queryKey: ["search", filter, query],
    queryFn: () => searchTracks(query, filter),
    enabled: enabled && !!query.trim(),
    staleTime: STALE_TIME,
  });
}

export function useSearchArtists(query: string, enabled = true) {
  return useQuery({
    queryKey: ["search", "artist", query],
    queryFn: () => searchArtists(query),
    enabled: enabled && !!query.trim(),
    staleTime: STALE_TIME,
  });
}

export function useSearchAlbums(query: string, enabled = true) {
  return useQuery({
    queryKey: ["search", "album", query],
    queryFn: () => searchAlbums(query),
    enabled: enabled && !!query.trim(),
    staleTime: STALE_TIME,
  });
}

export function useArtistTopTracks(artistId: number | null) {
  return useQuery({
    queryKey: ["artist", artistId, "top"],
    queryFn: () => getArtistTopTracks(artistId as number),
    enabled: artistId !== null,
    staleTime: STALE_TIME,
  });
}

export function useAlbumTracks(album: DeezerAlbum | null) {
  return useQuery({
    queryKey: ["album", album?.id, "tracks"],
    queryFn: () => getAlbumTracks(album as DeezerAlbum),
    enabled: album !== null,
    staleTime: STALE_TIME,
  });
}

export function useChartTracks(enabled = true) {
  return useQuery({
    queryKey: ["chart", "tracks"],
    queryFn: () => getChartTracks(),
    enabled,
    staleTime: STALE_TIME,
  });
}
