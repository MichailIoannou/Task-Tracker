<script lang="ts">
	import * as Card from '$lib/components/ui/card';
	import TagManager from '$lib/components/main/TagManager.svelte';
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Tags</Card.Title>
		<Card.Description>Rename, recolour or delete your tags.</Card.Description>
	</Card.Header>
	<Card.Content>
		<TagManager />
	</Card.Content>
</Card.Root>
