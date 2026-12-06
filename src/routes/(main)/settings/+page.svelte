<script lang="ts">
	import { isPhone } from '$lib/platform';
	import DataCard from '$lib/components/main/DataCard.svelte';
	import TagsCard from '$lib/components/main/TagsCard.svelte';
	import AppearanceCard from '$lib/components/main/AppearanceCard.svelte';
	import TrackingCard from '$lib/components/main/TrackingCard.svelte';
	import DeveloperCard from '$lib/components/main/DeveloperCard.svelte';
	import HintsCard from '$lib/components/main/HintsCard.svelte';
	import ShortcutsCard from '$lib/components/main/ShortcutsCard.svelte';
	import UpdatesCard from '$lib/components/updates/UpdatesCard.svelte';
</script>

<div class="mx-auto flex max-w-2xl flex-col gap-4">
	<h1 class="text-2xl font-semibold">Settings</h1>

	<!-- Most used first. -->
	<AppearanceCard />
	<TrackingCard />
	<TagsCard />
	<DataCard />
	{#if !isPhone}<HintsCard />{/if}
	{#if !isPhone}
		<ShortcutsCard />
		<UpdatesCard />
	{/if}
	<DeveloperCard />
</div>
