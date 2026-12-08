<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';

	let { form, data }: { form?: { error?: string }; data: { tokenConfigured: boolean } } = $props();
	let submitting = $state(false);
</script>

<svelte:head><title>Mulai — EverAfter</title></svelte:head>

<main class="min-h-screen bg-surface flex items-center justify-center px-gutter-md py-gutter-xl">
	<div class="w-full max-w-lg flex flex-col gap-gutter-lg">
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
				<h1 class="font-headline text-headline-md text-on-surface">Siapkan ruang kerja</h1>
				<p class="font-body text-body-md text-on-surface-variant">
					Dibuat sekali oleh pemilik akun, memakai token dari server.
				</p>
			</header>

			{#if !data.tokenConfigured}
				<p
					class="rounded bg-warning-container text-on-warning-container font-label text-label-md px-gutter-md py-gutter-sm"
				>
					SETUP_TOKEN belum diset di server, jadi pembuatan akun lewat halaman ini nonaktif.
				</p>
			{/if}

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
					<label class="field-label" for="token">Token setup</label>
					<input class="field" id="token" name="token" required autocomplete="off" />
				</div>
				<div>
					<label class="field-label" for="displayName">Nama Anda</label>
					<input class="field" id="displayName" name="displayName" required maxlength={80} />
				</div>
				<div>
					<label class="field-label" for="email">Email</label>
					<input class="field" id="email" name="email" type="email" required autocomplete="email" />
				</div>
				<div>
					<label class="field-label" for="password">Kata sandi</label>
					<input
						class="field"
						id="password"
						name="password"
						type="password"
						required
						minlength={8}
						autocomplete="new-password"
					/>
				</div>
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
					<div>
						<label class="field-label" for="partnerName">Nama pasangan</label>
						<input class="field" id="partnerName" name="partnerName" maxlength={80} />
					</div>
					<div>
						<label class="field-label" for="weddingTitle">Judul pernikahan</label>
						<input class="field" id="weddingTitle" name="weddingTitle" maxlength={120} />
					</div>
				</div>
				<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
					<div>
						<label class="field-label" for="weddingDate">Tanggal akad</label>
						<input class="field" id="weddingDate" name="weddingDate" type="date" />
					</div>
					<div>
						<label class="field-label" for="location">Lokasi</label>
						<input class="field" id="location" name="location" maxlength={200} />
					</div>
				</div>
				<button class="btn-primary justify-center" type="submit" disabled={submitting}>
					{submitting ? 'Menyiapkan...' : 'Buat ruang kerja'}
				</button>
			</form>
		</section>
	</div>
</main>
