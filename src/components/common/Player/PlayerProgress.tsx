import { usePlayerStore } from "@/components/common/Player/player.store";

export function PlayerProgress() {
	const { progress } = usePlayerStore();

	return (
		<div className="flex-1 h-1 bg-muted rounded">
			<div
				className="h-full w-1/3 bg-primary rounded transition-[width] duration-100 ease-linear"
				style={{
					width: `${progress}%`,
					background: 'var(--waves-gradient)'
				}}
			/>
		</div>
	);
}
