import { CoverTint } from './CoverTint';
import { PlayerDesktop } from './PlayerDesktop';
import { PlayerMobile } from './PlayerMobile';
import { useIsMobile } from '@/hooks/useMobile';
import { usePlayerStore } from './player.store';

export function Player() {
	const isMobile = useIsMobile();
	const currentTrack = usePlayerStore(state => state.currentTrack);

	// No saved/restored track and nothing playing or paused: no
	// collapsed player at all — on mobile the tab bar sits alone at
	// the bottom edge, on desktop there is no empty player bar.
	if (!currentTrack) return null;

	if (isMobile) return <PlayerMobile />;

	return (
		<footer className="fixed bottom-0 left-0 right-0 z-50 bg-background">
			{/* Subtle cover-color tint under the desktop bar. */}
			<CoverTint variant="mini" />
			<PlayerDesktop />
		</footer>
	);
}
