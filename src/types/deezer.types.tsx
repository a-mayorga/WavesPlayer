export type DeezerTrack = {
  id: number;
  title: string;
  preview: string;
  duration: number;
  artist: {
    id?: number;
    name: string;
  };
  album: {
    id?: number;
    title: string;
    cover_medium: string;
  };
};

export type DeezerArtist = {
  id: number;
  name: string;
  picture_medium: string;
  nb_fan?: number;
  nb_album?: number;
};

export type DeezerAlbum = {
  id: number;
  title: string;
  cover_medium: string;
  nb_tracks?: number;
  release_date?: string;
  artist: {
    id?: number;
    name: string;
  };
};

/** Search filter chips shown above the results. */
export type SearchFilter = "all" | "track" | "artist" | "album";
