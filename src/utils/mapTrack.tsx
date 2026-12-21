import type { DeezerTrack } from "@/types/deezer.types";
import type { Track } from "@/components/common/Player/player.store";

export function mapDeezerToTrack(track: DeezerTrack): Track {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist.name,
    album: track.album.title,
    albumId: track.album.id,
    cover: track.album.cover_medium,
    previewUrl: track.preview,
    duration: track.duration,
  };
}
