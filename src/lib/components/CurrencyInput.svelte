<script lang="ts">
	import { untrack } from 'svelte';

	let {
		id,
		name,
		value = '',
		required = false,
		placeholder = '0',
		ariaLabel = 'Nominal rupiah'
	}: {
		id: string;
		name: string;
		value?: string | number | null;
		required?: boolean;
		placeholder?: string;
		ariaLabel?: string;
	} = $props();

	const toDisplay = (raw: string | number | null | undefined) => {
		const digits = String(raw ?? '').replace(/\D/g, '');
		return digits ? Number(digits).toLocaleString('id-ID') : '';
	};
	let display = $state(untrack(() => toDisplay(value)));

	function handleInput(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const digits = input.value.replace(/\D/g, '');
		const next = digits ? Number(digits).toLocaleString('id-ID') : '';
		if (input.value !== next) input.value = next;
		display = next;
	}
</script>

<div class="relative">
	<span class="currency-prefix" aria-hidden="true">Rp</span>
	<input
		class="field field-currency tabular-nums"
		{id}
		{name}
		{required}
		{placeholder}
		aria-label={ariaLabel}
		inputmode="numeric"
		autocomplete="off"
		value={display}
		oninput={handleInput}
	/>
</div>
