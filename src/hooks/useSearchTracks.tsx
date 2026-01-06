import { useQuery } from "@tanstack/react-query";

import { searchTracks } from "@/services/deezer";

export function useSearchTracks(query: string) {
  return useQuery({
    queryKey: ["search", query],
    queryFn: () => searchTracks(query),
    enabled: !!query,
    staleTime: 1000 * 60,
  });
}
