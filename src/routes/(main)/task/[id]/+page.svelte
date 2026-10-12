<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import TaskView from '$lib/components/main/TaskView.svelte';
</script>

<TaskView id={page.params.id ?? ''} ongone={() => goto('/today')} />
