import { PlayerDesktop } from './PlayerDesktop';
import { PlayerMobile } from './PlayerMobile';
import { useIsMobile } from '@/hooks/useMobile';

export function Player() {
	const isMobile = useIsMobile();

	if (isMobile) return <PlayerMobile />;

	return (
		<footer className="fixed bottom-0 left-0 right-0 z-50 bg-background">
			<PlayerDesktop />
		</footer>
	);
}
