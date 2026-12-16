import { Heart } from 'lucide-react';

import type { Track } from '@/components/common/Player/player.store';
import {
	selectIsFavorite,
	useFavoritesStore
} from '@/features/favorites.store';

type FavoriteButtonProps = {
	track: Track;
	className?: string;
	iconClassName?: string;
};

/**
 * Heart toggle for local favorites. Rendered inside tappable rows,
 * cards, queue rows, and the fullscreen controls, so it stops
 * propagation and carries `data-player-no-drag`: favoriting must
 * never play a row, jump the queue, or start an expand/collapse or
 * swipe prev/next gesture.
 */
export function FavoriteButton({
	track,
	className = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-background [@media(hover:hover)]:hover:text-foreground',
	iconClassName = 'h-5 w-5'
}: FavoriteButtonProps) {
	const isFavorite = useFavoritesStore(selectIsFavorite(track.id));
	const toggleFavorite = useFavoritesStore(state => state.toggleFavorite);

	if (!track.id) return null;

	return (
		<button
			type="button"
			data-player-no-drag
			aria-pressed={isFavorite}
			aria-label={
				isFavorite
					? `Remove ${track.title} from favorites`
					: `Add ${track.title} to favorites`
			}
			onPointerUp={event => event.stopPropagation()}
			onClick={event => {
				event.stopPropagation();
				toggleFavorite(track);
			}}
			className={className}>
			<span key={String(isFavorite)} className="favorite-pop flex">
				<Heart
					className={`${iconClassName} ${
						isFavorite ? 'fill-rose-500 text-rose-500' : ''
					}`}
					aria-hidden="true"
				/>
			</span>
		</button>
	);
}
