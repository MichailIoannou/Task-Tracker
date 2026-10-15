<script lang="ts">
	/** Kit tabs: a row of tabs, one active. */
	let {
		tabs,
		active = $bindable('')
	}: { tabs: { id: string; label: string; count?: number }[]; active?: string } = $props();
</script>

<div role="tablist" class="inline-flex gap-1 rounded-lg bg-muted p-1">
	{#each tabs as t (t.id)}
		<button
			role="tab"
			aria-selected={active === t.id}
			class="rounded-md px-3 py-1 text-sm transition-colors {active === t.id
				? 'bg-background text-foreground shadow-sm'
				: 'text-muted-foreground hover:text-foreground'}"
			onclick={() => (active = t.id)}
		>
			{t.label}{#if t.count}<span class="ml-1 text-xs text-primary">{t.count}</span>{/if}
		</button>
	{/each}
</div>
