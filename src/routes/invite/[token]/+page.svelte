<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import { formatShortDate } from '$lib/format';
	import type { PageData, ActionData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let submitting = $state(false);
	const expiresLabel = $derived(
		data.valid && data.expiresAt ? formatShortDate(new Date(data.expiresAt)) : ''
	);
</script>

<svelte:head><title>Terima Undangan — EverAfter</title></svelte:head>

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
			{#if data.valid}
				<header class="flex flex-col gap-gutter-xs">
					<h1 class="font-headline text-headline-md text-on-surface">Gabung ruang kerja</h1>
					<p class="font-body text-body-md text-on-surface-variant">
						Anda diundang ke <strong class="text-on-surface">{data.weddingTitle}</strong>
						sebagai <strong class="text-on-surface">{data.email}</strong>.
					</p>
					<p class="font-body text-body-sm text-on-surface-variant">
						{#if expiresLabel}
							Tautan berlaku sampai {expiresLabel}.
						{:else}
							Tautan ini tidak memiliki masa berlaku.
						{/if}
					</p>
				</header>

				{#if form?.error}
					<p
						class="rounded-md bg-error-container text-on-error-container font-label text-label-md px-gutter-md py-gutter-sm"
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
						<label class="field-label" for="displayName">Nama Anda</label>
						<input
							class="field"
							id="displayName"
							name="displayName"
							required
							maxlength={80}
							autocomplete="name"
							value={form?.displayName ?? ''}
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
							minlength={10}
							autocomplete="new-password"
						/>
						<p class="font-body text-body-sm text-on-surface-variant mt-1">
							Minimal 10 karakter, memuat huruf dan angka.
						</p>
					</div>
					<div>
						<label class="field-label" for="confirmPassword">Ulangi kata sandi</label>
						<input
							class="field"
							id="confirmPassword"
							name="confirmPassword"
							type="password"
							required
							minlength={10}
							autocomplete="new-password"
						/>
					</div>
					<button type="submit" class="btn-primary" disabled={submitting}>
						<Icon symbol="login" size={18} /><span
							>{submitting ? 'Memproses…' : 'Gabung dan masuk'}</span
						>
					</button>
				</form>
			{:else}
				<header class="flex flex-col gap-gutter-xs">
					<h1 class="font-headline text-headline-md text-on-surface">Undangan tidak berlaku</h1>
					<p class="font-body text-body-md text-on-surface-variant" role="alert">
						{data.error}
					</p>
				</header>
				<a href="/login" class="btn-primary">
					<Icon symbol="login" size={18} /><span>Ke halaman masuk</span>
				</a>
			{/if}
		</section>
	</div>
</main>
