import { Outlet } from 'react-router-dom';

import { AppSidebar } from '@/components/layout/AppSidebar';
import { Header } from './Header';
import { SidebarProvider } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/useMobile';
import { usePlayerStore } from '@/components/common/Player/player.store';

export function AppLayout() {
	const isMobile = useIsMobile();
	const hasTrack = usePlayerStore(state => state.currentTrack !== null);

	return (
		<SidebarProvider className={`${isMobile ? 'flex flex-col' : ''}`}>
			<AppSidebar />
			{isMobile && <Header />}
			<main
				className={`flex-1 overflow-y-auto bg-background ${
					hasTrack
						? 'pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-20'
						: // No collapsed player: only the mobile tab bar
							// (57px + safe area) overlays content.
							'pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-6'
				}`}>
				<Outlet />
			</main>
		</SidebarProvider>
	);
}
