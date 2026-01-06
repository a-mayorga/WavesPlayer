import { PlayerControls } from './PlayerControls';
import { Sheet, SheetContent } from '../../ui/sheet';
import { usePlayerStore } from '@/components/common/Player/player.store';

export function PlayerFullscreen() {
	const { isFullscreenOpen, closeFullscreen, currentTrack } = usePlayerStore();

	if (!currentTrack) return null;

	return (
		<Sheet open={isFullscreenOpen} onOpenChange={closeFullscreen}>
			<SheetContent side="bottom" className="w-full h-full">
				<div className="flex flex-col h-full w-full align-center justify-center p-6">
					<img
						src={currentTrack?.cover}
						className="w-full aspect-square rounded-lg mb-6"
					/>

					<div className="mb-6">
						<h2 className="text-lg font-semibold">{currentTrack?.title}</h2>
						<p className="text-sm text-muted-foreground">
							{currentTrack?.artist}
						</p>
					</div>

					<PlayerControls />
				</div>
			</SheetContent>
		</Sheet>
	);
}
