import { Search } from 'lucide-react';

import logoDark from '@/assets/images/waves-player-logo-dark.svg';
import logoLight from '@/assets/images/waves-player-logo.svg';
import { useIsMobile } from '@/hooks/useMobile';
import { useTheme } from '@/components/providers/ThemeProvider';

export function Header() {
	const isMobile = useIsMobile();
	const { theme } = useTheme();

	return (
		<header className="sticky p-6 top-0 bg-background">
			<div className="flex space-x-4 justify-between items-center">
				{isMobile && (
					<>
						<img
							src={theme === 'dark' ? logoDark : logoLight}
							alt="Waves Player"
							className="w-[55%] m-0"
						/>
						<Search className="size-6" />
					</>
				)}
			</div>
		</header>
	);
}
