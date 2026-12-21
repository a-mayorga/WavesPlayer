import { Outlet } from 'react-router-dom';

import { Player } from '@/components/common/Player';
import { useAudioEngine } from '@/hooks/useAudioEngine';
import { usePlayerSession } from '@/hooks/usePlayerSession';

export function RootLayout() {
	usePlayerSession();
	useAudioEngine();

	return (
		<div className="h-full flex flex-col overflow-hidden">
			<Outlet />
			<Player />
		</div>
	);
}
