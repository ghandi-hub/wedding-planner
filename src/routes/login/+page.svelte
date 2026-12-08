<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';

	let { form }: { form?: { error?: string; email?: string } } = $props();
	let submitting = $state(false);
	let showPassword = $state(false);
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
					<label class="field-label" for="email">Email <span class="required-mark">*</span></label>
					<input
						class="field"
						id="email"
						name="email"
						type="email"
						required
						aria-required="true"
						autocomplete="email"
						value={form?.email ?? ''}
					/>
				</div>
				<div>
					<label class="field-label" for="password"
						>Kata sandi <span class="required-mark">*</span></label
					>
					<div class="relative">
						<input
							class="field pr-12"
							id="password"
							name="password"
							type={showPassword ? 'text' : 'password'}
							required
							aria-required="true"
							autocomplete="current-password"
						/>
						<button
							type="button"
							class="icon-btn absolute right-0 top-1/2 -translate-y-1/2"
							aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
							aria-pressed={showPassword}
							onclick={() => (showPassword = !showPassword)}
						>
							{#if showPassword}
								<svg
									width="20"
									height="20"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									aria-hidden="true"
								>
									<path
										d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"
									/>
									<path
										d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"
									/>
									<path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
									<line x1="1" y1="1" x2="23" y2="23" />
								</svg>
							{:else}
								<svg
									width="20"
									height="20"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									aria-hidden="true"
								>
									<path d="M2 12s3.5-8 10-8 10 8 10 8-3.5 8-10 8-10-8-10-8z" />
									<circle cx="12" cy="12" r="3" />
								</svg>
							{/if}
						</button>
					</div>
				</div>
				<button class="btn-primary justify-center" type="submit" disabled={submitting}>
					{submitting ? 'Memproses...' : 'Masuk'}
				</button>
			</form>
			<p class="font-body text-body-sm text-on-surface-variant">
				Belum punya akun? Minta tautan undangan dari pasangan Anda. Lupa kata sandi? Hubungi
				pasangan atau pemilik ruang kerja untuk dibuatkan akses baru.
			</p>
		</section>
	</div>
</main>
