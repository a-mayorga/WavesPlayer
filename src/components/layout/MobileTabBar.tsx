import { Heart, Home, Search } from 'lucide-react';

export type MobileTab = 'home' | 'search' | 'favorites';

const TABS: { value: MobileTab; label: string; icon: typeof Home }[] = [
	{ value: 'home', label: 'Home', icon: Home },
	{ value: 'search', label: 'Search', icon: Search },
	{ value: 'favorites', label: 'Favorites', icon: Heart }
];

const GRADIENT_ID = 'mobile-tab-gradient';

type MobileTabBarProps = {
	activeTab: MobileTab;
	onChange: (tab: MobileTab) => void;
};

/**
 * Bottom-attached tab bar (mobile only), designed as an extension of
 * the collapsed player: the mini-player sits directly above it and a
 * solid 1px white/gray divider line — painted on the player sheet's
 * bottom edge, overlapping this bar's top row — marks the division
 * between player and tabs (a visual divider, not a gap). Both share
 * the background surface so they read as one unit. The fullscreen player
 * sheet (z-50) covers it when expanded. Tabs are vertical stacks —
 * icon on top, label below — with no count badges and no top
 * indicator; the selected tab carries the app violet→blue gradient
 * on both its icon and its label.
 */
export function MobileTabBar({ activeTab, onChange }: MobileTabBarProps) {
	return (
		<nav
			aria-label="Primary"
			data-testid="mobile-tab-bar"
			className="fixed inset-x-0 bottom-0 z-40 bg-background md:hidden"
			style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
			{/* Shared gradient definition for the active tab icon. */}
			<svg aria-hidden="true" className="absolute h-0 w-0">
				<defs>
					<linearGradient
						id={GRADIENT_ID}
						x1="0%"
						y1="0%"
						x2="100%"
						y2="100%">
						<stop
							offset="0%"
							style={{ stopColor: 'var(--waves-from)' }}
						/>
						<stop
							offset="100%"
							style={{ stopColor: 'var(--waves-to)' }}
						/>
					</linearGradient>
				</defs>
			</svg>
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
							className={`flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium leading-none transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none ${
								isActive ? '' : 'text-muted-foreground'
							}`}>
							<Icon
								className="h-6 w-6"
								aria-hidden="true"
								{...(isActive
									? {
											stroke: `url(#${GRADIENT_ID})`,
											...(value === 'favorites'
												? {
														fill: `url(#${GRADIENT_ID})`
													}
												: {})
										}
									: {})}
							/>
							<span
								style={
									isActive
										? {
												backgroundImage:
													'var(--waves-gradient)',
												WebkitBackgroundClip: 'text',
												backgroundClip: 'text',
												color: 'transparent'
											}
										: undefined
								}>
								{label}
							</span>
						</button>
					);
				})}
			</div>
		</nav>
	);
}
