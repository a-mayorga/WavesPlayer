import { Heart, Home, Search } from 'lucide-react';

export type MobileTab = 'home' | 'search' | 'favorites';

const TABS: { value: MobileTab; label: string; icon: typeof Home }[] = [
	{ value: 'home', label: 'Home', icon: Home },
	{ value: 'search', label: 'Search', icon: Search },
	{ value: 'favorites', label: 'Favorites', icon: Heart }
];

type MobileTabBarProps = {
	activeTab: MobileTab;
	onChange: (tab: MobileTab) => void;
	favoritesCount: number;
};

/**
 * Floating pill-shaped bottom tab bar (mobile only). It sits below
 * the mini-player, which floats above it, and under the fullscreen
 * player sheet (z-50), so expanding the player covers it.
 */
export function MobileTabBar({
	activeTab,
	onChange,
	favoritesCount
}: MobileTabBarProps) {
	return (
		<nav
			aria-label="Primary"
			className="fixed inset-x-4 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 md:hidden">
			<div
				role="tablist"
				aria-label="Waves Player sections"
				className="flex rounded-full border border-border bg-background/80 p-1 shadow-[0_12px_32px_rgb(0_0_0/0.28)] backdrop-blur-xl">
				{TABS.map(({ value, label, icon: Icon }) => {
					const isActive = activeTab === value;
					return (
						<button
							key={value}
							type="button"
							role="tab"
							aria-selected={isActive}
							aria-label={
								value === 'favorites' && favoritesCount > 0
									? `Favorites, ${favoritesCount} saved`
									: label
							}
							onClick={() => onChange(value)}
							className={`relative flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none ${
								isActive
									? 'text-white shadow-sm'
									: 'text-muted-foreground'
							}`}
							style={
								isActive
									? { background: 'var(--waves-gradient)' }
									: undefined
							}>
							<Icon
								className={`h-5 w-5 ${
									value === 'favorites' && isActive
										? 'fill-current'
										: ''
								}`}
								aria-hidden="true"
							/>
							<span>{label}</span>
							{value === 'favorites' && favoritesCount > 0 && (
								<span
									aria-hidden="true"
									className={`rounded-full px-1.5 text-xs font-semibold ${
										isActive
											? 'bg-white/25 text-white'
											: 'bg-muted text-muted-foreground'
									}`}>
									{favoritesCount}
								</span>
							)}
						</button>
					);
				})}
			</div>
		</nav>
	);
}
