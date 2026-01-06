export type DeezerTrack = {
  id: number;
  title: string;
  preview: string;
  duration: number;
  artist: {
    name: string;
  };
  album: {
    title: string;
    cover_medium: string;
  };
};
