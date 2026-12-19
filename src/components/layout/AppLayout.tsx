import { Outlet } from 'react-router-dom';

import { AppSidebar } from '@/components/layout/AppSidebar';
import { Header } from './Header';
import { SidebarProvider } from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/useMobile';

export function AppLayout() {
	const isMobile = useIsMobile();

	return (
		<SidebarProvider className={`${isMobile ? 'flex flex-col' : ''}`}>
			<AppSidebar />
			{isMobile && <Header />}
			<main className="flex-1 overflow-y-auto bg-background pb-[calc(9rem+env(safe-area-inset-bottom))] md:pb-20">
				<Outlet />
			</main>
		</SidebarProvider>
	);
}
