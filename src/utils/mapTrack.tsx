import type { DeezerTrack } from "@/types/deezer.types";
import type { Track } from "@/components/common/Player/player.store";

export function mapDeezerToTrack(track: DeezerTrack): Track {
  return {
    title: track.title,
    artist: track.artist.name,
    cover: track.album.cover_medium,
    previewUrl: track.preview,
  };
}
