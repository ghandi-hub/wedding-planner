<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import { formatShortDate } from '$lib/format';
	import type { PageData, ActionData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	let submitting = $state(false);
	let copied = $state(false);
	let copyFailed = $state(false);

	const members = $derived(data.members);
	const expiresLabel = $derived(
		data.pending?.expiresAt ? formatShortDate(new Date(data.pending.expiresAt)) : null
	);

	async function copyLink(link: string) {
		copyFailed = false;
		copied = false;
		try {
			await navigator.clipboard.writeText(link);
			copied = true;
		} catch {
			copyFailed = true;
		}
	}

	function selectLink(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		input.select();
	}
</script>

<svelte:head><title>Anggota Ruang Kerja — EverAfter</title></svelte:head>

<div class="flex flex-col gap-gutter-lg">
	<div>
		<h1 class="font-headline text-headline-md text-on-surface">Anggota Ruang Kerja</h1>
		<p class="font-body text-body-md text-on-surface-variant mt-gutter-xs">
			Ruang kerja ini dipakai berdua. Undang pasangan Anda dengan tautan undangan; tautan tersebut
			hanya bisa dipakai satu kali.
		</p>
	</div>

	{#if form?.error}
		<p
			class="rounded-md bg-error-container text-on-error-container font-body text-body-md px-gutter-md py-gutter-sm"
			role="alert"
		>
			{form.error}
		</p>
	{/if}

	<section
		class="surface-card p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-sm"
		aria-label="Hak akses pasangan"
	>
		<div class="flex items-center gap-gutter-sm">
			<Icon symbol="group" size={20} />
			<h2 class="font-title text-title-md text-on-surface">Hak akses pasangan</h2>
		</div>
		<p class="font-body text-body-sm text-on-surface-variant">
			Pasangan yang bergabung lewat tautan undangan berperan sebagai anggota ruang kerja dan dapat
			melihat serta mengelola anggaran, pembayaran, vendor, tugas, dan dokumen bersama Anda. Hanya
			pemilik ruang kerja yang dapat mengundang atau mencabut anggota.
		</p>
	</section>

	<section class="surface-card p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
		<div class="flex items-center justify-between gap-gutter-sm">
			<h2 class="font-title text-title-md text-on-surface">Anggota aktif</h2>
			<span class="pill bg-surface-container text-on-surface-variant tabular-nums">
				{members.length} / 2
			</span>
		</div>
		<ul class="flex flex-col divide-y divide-outline-variant">
			{#each members as member (member.id)}
				<li class="py-gutter-sm flex items-center gap-gutter-sm">
					<span
						class="w-9 h-9 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-label text-label-sm shrink-0"
					>
						{member.displayName.trim().slice(0, 1).toUpperCase()}
					</span>
					<div class="min-w-0 flex-1">
						<p class="font-title text-title-sm text-on-surface truncate">
							{member.displayName}
						</p>
						<p class="font-body text-body-sm text-on-surface-variant truncate">
							{member.email}
						</p>
					</div>
					<span class="pill bg-tertiary-container text-on-tertiary-container shrink-0">
						{member.role === 'owner' ? 'Pemilik' : 'Anggota'}
					</span>
				</li>
			{/each}
		</ul>
	</section>

	{#if data.slotsLeft > 0}
		{#if form?.ok}
			<section
				class="surface-card p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md border-2 border-success"
			>
				<div class="flex items-center gap-gutter-sm">
					<Icon symbol="mark_email_read" size={22} />
					<h3 class="font-title text-title-md text-on-surface">Tautan undangan siap</h3>
				</div>
				<p class="font-body text-body-md text-on-surface-variant">
					Kirim tautan ini ke <strong class="text-on-surface">{form.email}</strong>.
					{#if form.expiresAt}
						Berlaku sampai {formatShortDate(new Date(form.expiresAt))}.
					{:else}
						Tautan ini <strong class="text-on-surface">tanpa batas waktu</strong>; siapa pun yang
						memegangnya bisa bergabung kapan saja.
					{/if}
					Membuat tautan baru akan membatalkan tautan sebelumnya.
				</p>
				<div class="flex flex-col sm:flex-row gap-gutter-sm">
					<input
						class="field font-mono text-body-sm"
						value={form.inviteUrl}
						readonly
						onfocus={selectLink}
						aria-label="Tautan undangan"
					/>
					<button
						type="button"
						class="btn-primary shrink-0"
						onclick={() => copyLink(form.inviteUrl)}
					>
						<Icon symbol="link" size={18} /><span>{copied ? 'Tersalin' : 'Salin tautan'}</span>
					</button>
				</div>
				{#if copyFailed}
					<p class="font-body text-body-sm text-on-surface-variant">
						Penyalinan otomatis diblokir peramban. Pilih isi kolom di atas lalu salin manual.
					</p>
				{/if}
			</section>
		{:else if data.pending}
			<p
				class="rounded-md bg-warning-container text-on-warning-container font-body text-body-sm px-gutter-md py-gutter-sm"
			>
				<strong class="block">Undangan tertunda</strong>
				Undangan untuk <strong class="text-on-surface">{data.pending.email}</strong>
				{#if expiresLabel}
					masih berlaku sampai {expiresLabel}.
				{:else}
					masih berlaku tanpa batas waktu.
				{/if}
				Tautannya tidak dapat ditampilkan ulang; buat undangan baru bila tautan lama hilang.
			</p>
		{/if}

		<section class="surface-card p-gutter-md lg:p-gutter-lg flex flex-col gap-gutter-md">
			<div>
				<h3 class="font-title text-title-md text-on-surface">Undang pasangan</h3>
				<p class="font-body text-body-sm text-on-surface-variant">
					Dia akan membuat akunnya sendiri lewat tautan undangan.
				</p>
			</div>
			<form
				method="POST"
				use:enhance={() => {
					submitting = true;
					copied = false;
					copyFailed = false;
					return async ({ update }) => {
						await update();
						submitting = false;
					};
				}}
				class="flex flex-col sm:flex-row sm:items-end gap-gutter-md"
			>
				<div class="flex-1 min-w-0">
					<label class="field-label" for="invite-email"
						>Email pasangan <span class="required-mark">*</span></label
					>
					<input
						class="field"
						id="invite-email"
						name="email"
						type="email"
						required
						aria-required="true"
						autocomplete="off"
						placeholder="nama@contoh.com"
					/>
				</div>
				<div class="sm:w-44">
					<label class="field-label" for="invite-expiry">Berlaku (hari)</label>
					<select class="field" id="invite-expiry" name="expiresInDays">
						<option value="1">1 hari</option>
						<option value="3">3 hari</option>
						<option value="7" selected>7 hari</option>
						<option value="14">14 hari</option>
						<option value="30">30 hari</option>
						<option value="0">Tanpa kedaluwarsa</option>
					</select>
				</div>
				<button type="submit" class="btn-primary shrink-0" disabled={submitting}>
					<Icon symbol="person_add" size={18} /><span
						>{submitting ? 'Membuat…' : 'Buat undangan'}</span
					>
				</button>
			</form>
		</section>
	{:else}
		<p
			class="rounded-md bg-success-container text-on-success-container font-body text-body-md px-gutter-md py-gutter-sm"
		>
			Ruang kerja sudah berisi dua anggota. Tidak ada slot undangan tersisa.
		</p>
	{/if}
</div>
