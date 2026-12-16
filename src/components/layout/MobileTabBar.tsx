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
};

/**
 * Bottom-attached tab bar (mobile only), designed as an extension of
 * the collapsed player: the mini-player sits directly above it, the
 * 1px top border is the divider between them, and both share the
 * background surface so they read as one unit. The fullscreen player
 * sheet (z-50) covers it when expanded. Tabs are vertical stacks —
 * icon on top, label below — with no count badges.
 */
export function MobileTabBar({ activeTab, onChange }: MobileTabBarProps) {
	return (
		<nav
			aria-label="Primary"
			data-testid="mobile-tab-bar"
			className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background md:hidden"
			style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
			<div
				role="tablist"
				aria-label="Waves Player sections"
				className="flex h-14">
				{TABS.map(({ value, label, icon: Icon }) => {
					const isActive = activeTab === value;
					return (
						<button
							key={value}
							type="button"
							role="tab"
							aria-selected={isActive}
							aria-label={label}
							onClick={() => onChange(value)}
							className={`relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium leading-none transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none ${
								isActive ? '' : 'text-muted-foreground'
							}`}
							style={
								isActive ? { color: 'var(--waves-from)' } : undefined
							}>
							{isActive && (
								<span
									aria-hidden="true"
									className="absolute -top-px h-0.5 w-10 rounded-full"
									style={{ background: 'var(--waves-gradient)' }}
								/>
							)}
							<Icon
								className={`h-6 w-6 ${
									value === 'favorites' && isActive
										? 'fill-current'
										: ''
								}`}
								aria-hidden="true"
							/>
							<span>{label}</span>
						</button>
					);
				})}
			</div>
		</nav>
	);
}
