import { ListMusic, Pause, Play, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import { FavoriteButton } from '@/components/common/FavoriteButton';
import { usePlayerStore } from '@/components/common/Player/player.store';
import { RepeatButton } from './RepeatButton';
import { ShuffleButton } from './ShuffleButton';

type PlayerQueuePanelProps = {
	variant: 'mobile' | 'desktop';
	open: boolean;
	onClose: () => void;
};

function PlayingIndicator({ isPlaying }: { isPlaying: boolean }) {
	if (!isPlaying) {
		return <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />;
	}
	return (
		<span
			aria-hidden="true"
			className="flex h-4 shrink-0 items-end gap-[3px]">
			<span className="w-[3px] animate-pulse rounded-full bg-current [height:60%]" />
			<span className="w-[3px] animate-pulse rounded-full bg-current [animation-delay:150ms] [height:100%]" />
			<span className="w-[3px] animate-pulse rounded-full bg-current [animation-delay:300ms] [height:45%]" />
		</span>
	);
}

/**
 * "Up next" queue list. Rendered in a portal above the player so
 * its own scroll area never fights the mobile expand/collapse
 * gesture (the sheet behind it uses touch-action: none).
 */
export function PlayerQueuePanel({
	variant,
	open,
	onClose
}: PlayerQueuePanelProps) {
	const queue = usePlayerStore(state => state.queue);
	const queueIndex = usePlayerStore(state => state.queueIndex);
	const isPlaying = usePlayerStore(state => state.isPlaying);
	const jumpTo = usePlayerStore(state => state.jumpTo);
	const removeFromQueue = usePlayerStore(state => state.removeFromQueue);
	const currentRowRef = useRef<HTMLLIElement | null>(null);
	const openedAtRef = useRef(0);
	const wasOpenRef = useRef(false);
	if (open && !wasOpenRef.current) {
		// Stamp during render, before the trailing click of the
		// opening tap can reach the backdrop.
		openedAtRef.current = performance.now();
	}
	wasOpenRef.current = open;

	useEffect(() => {
		if (!open) return;
		currentRowRef.current?.scrollIntoView?.({ block: 'center' });
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') onClose();
		};
		window.addEventListener('keydown', handleKeyDown);
		return () => window.removeEventListener('keydown', handleKeyDown);
	}, [open, onClose]);

	if (!open) return null;

	const panelClassName =
		variant === 'mobile'
			? 'fixed inset-x-0 bottom-0 z-[70] flex max-h-[72dvh] flex-col rounded-t-3xl border-t border-border bg-background text-foreground shadow-[0_-16px_40px_rgb(0_0_0/0.35)]'
			: 'fixed bottom-28 right-6 z-[70] flex max-h-[62vh] w-96 max-w-[calc(100vw-3rem)] flex-col rounded-2xl border border-border bg-background text-foreground shadow-[0_16px_40px_rgb(0_0_0/0.3)]';

	return createPortal(
		<>
			<div
				aria-hidden="true"
				data-testid="queue-backdrop"
				className={`fixed inset-0 z-[60] ${
					variant === 'mobile' ? 'bg-black/45' : 'bg-transparent'
				}`}
				onClick={() => {
					// The mobile toggle opens this panel on pointer-up,
					// so the backdrop mounts under the finger and the
					// trailing click of that same tap lands here.
					// Ignore clicks in the first moments after opening
					// or the panel closes itself instantly.
					if (performance.now() - openedAtRef.current < 400) return;
					onClose();
				}}
			/>
			<section
				role="dialog"
				aria-modal={variant === 'mobile'}
				aria-label="Playback queue"
				data-testid="queue-panel"
				className={panelClassName}
				style={{
					paddingBottom:
						variant === 'mobile'
							? 'env(safe-area-inset-bottom)'
							: undefined
				}}>
				{variant === 'mobile' && (
					<div
						aria-hidden="true"
						className="mx-auto mt-2 h-1.5 w-11 rounded-full bg-muted-foreground/40"
					/>
				)}
				<header className="flex items-center gap-2 px-5 pb-2 pt-4">
					<ListMusic className="h-5 w-5" aria-hidden="true" />
					<h2 className="text-base font-semibold">Up next</h2>
					{queue.length > 0 && (
						<span className="text-sm text-muted-foreground">
							{queueIndex + 1} of {queue.length}
						</span>
					)}
					<RepeatButton className="ml-auto flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:hover:bg-muted" />
					<ShuffleButton className="flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-35 [@media(hover:hover)]:hover:bg-muted" />
					<button
						type="button"
						aria-label="Close queue"
						autoFocus
						onClick={onClose}
						className="flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-muted">
						<X className="h-5 w-5" aria-hidden="true" />
					</button>
				</header>

				{queue.length === 0 ? (
					<p className="px-5 pb-8 pt-2 text-sm text-muted-foreground">
						The queue is empty. Search for a song and tap it to start
						a queue from those results.
					</p>
				) : (
					<>
						<ol className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 [touch-action:pan-y]">
							{queue.map((entry, index) => {
								const isCurrent = index === queueIndex;
								return (
									<li
										key={entry.entryId}
										ref={isCurrent ? currentRowRef : undefined}
										className={`flex items-center gap-1 rounded-xl pr-1 ${
											isCurrent ? 'bg-muted' : ''
										}`}>
										<button
											type="button"
											aria-current={isCurrent || undefined}
											aria-label={
												isCurrent
													? `Now playing: ${entry.track.title} by ${entry.track.artist}`
													: `Play ${entry.track.title} by ${entry.track.artist}`
											}
											onClick={() => {
												jumpTo(index);
												if (variant === 'mobile') onClose();
											}}
											className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-muted">
											<img
												src={entry.track.cover}
												alt=""
												draggable={false}
												decoding="async"
												className="h-11 w-11 shrink-0 rounded-lg object-cover"
											/>
											<span className="min-w-0 flex-1">
												<span
													className={`block truncate text-sm ${
														isCurrent
															? 'font-semibold'
															: 'font-medium'
													}`}>
													{entry.track.title}
												</span>
												<span className="block truncate text-xs text-muted-foreground">
													{entry.track.artist}
												</span>
											</span>
											{isCurrent ? (
												<PlayingIndicator isPlaying={isPlaying} />
											) : (
												<Play
													className="h-4 w-4 shrink-0 text-muted-foreground"
													aria-hidden="true"
												/>
											)}
										</button>
										{entry.track.id && (
											<FavoriteButton
												track={entry.track}
												className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-background"
												iconClassName="h-4 w-4"
											/>
										)}
										<button
											type="button"
											aria-label={`Remove ${entry.track.title} from queue`}
											onClick={() => removeFromQueue(index)}
											className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(hover:hover)]:hover:bg-background">
											<X className="h-4 w-4" aria-hidden="true" />
										</button>
									</li>
								);
							})}
						</ol>
						{queue.length === 1 && (
							<p className="px-5 pb-6 text-sm text-muted-foreground">
								Nothing else queued. Add tracks from search results
								with the add-to-queue button.
							</p>
						)}
					</>
				)}
			</section>
		</>,
		document.body
	);
}
