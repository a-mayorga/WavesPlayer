import { PlayerDesktop } from './PlayerDesktop';
import { PlayerMobile } from './PlayerMobile';
import { useIsMobile } from '@/hooks/useMobile';
import { usePlayerStore } from '@/components/common/Player/player.store';

export function Player() {
	const isMobile = useIsMobile();
	const { openFullscreen } = usePlayerStore();

	return (
		<footer
			className="fixed bottom-0 left-0 right-0 bg-background z-50"
			onClick={isMobile ? openFullscreen : () => {}}>
			{isMobile ? <PlayerMobile /> : <PlayerDesktop />}
		</footer>
	);
}
