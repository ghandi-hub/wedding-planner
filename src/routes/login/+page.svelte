<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';

	let { form }: { form?: { error?: string; email?: string } } = $props();
	let submitting = $state(false);
</script>

<svelte:head><title>Masuk — EverAfter</title></svelte:head>

<main class="min-h-screen bg-surface flex items-center justify-center px-gutter-md py-gutter-xl">
	<div class="w-full max-w-md flex flex-col gap-gutter-lg">
		<div class="flex items-center gap-gutter-sm">
			<div class="w-9 h-9 rounded-md bg-primary text-on-primary flex items-center justify-center">
				<Icon symbol="spa" size={20} />
			</div>
			<div>
				<span class="font-headline text-headline-sm text-on-surface block leading-none"
					>EverAfter</span
				>
				<span class="font-label text-label-sm text-on-surface-variant">Perencana Pernikahan</span>
			</div>
		</div>

		<section class="surface-card p-gutter-lg flex flex-col gap-gutter-md">
			<header class="flex flex-col gap-gutter-xs">
				<h1 class="font-headline text-headline-md text-on-surface">Masuk</h1>
				<p class="font-body text-body-md text-on-surface-variant">
					Ruang kerja pernikahan Anda dan pasangan.
				</p>
			</header>

			{#if form?.error}
				<p
					class="rounded bg-error-container text-on-error-container font-label text-label-md px-gutter-md py-gutter-sm"
					role="alert"
				>
					{form.error}
				</p>
			{/if}

			<form
				method="POST"
				use:enhance={() => {
					submitting = true;
					return async ({ update }) => {
						await update();
						submitting = false;
					};
				}}
				class="flex flex-col gap-gutter-md"
			>
				<div>
					<label class="field-label" for="email">Email</label>
					<input
						class="field"
						id="email"
						name="email"
						type="email"
						required
						autocomplete="email"
						value={form?.email ?? ''}
					/>
				</div>
				<div>
					<label class="field-label" for="password">Kata sandi</label>
					<input
						class="field"
						id="password"
						name="password"
						type="password"
						required
						autocomplete="current-password"
					/>
				</div>
				<button class="btn-primary justify-center" type="submit" disabled={submitting}>
					{submitting ? 'Memproses...' : 'Masuk'}
				</button>
			</form>
		</section>
	</div>
</main>
