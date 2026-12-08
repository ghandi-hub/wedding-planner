<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import { backdropClose } from '$lib/actions/backdrop-close';
	import CurrencyInput from '$lib/components/CurrencyInput.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { formatIdr, formatShortDate } from '$lib/format';

	let { data, form }: { data: any; form: any } = $props();

	const vendors = $derived(data.vendors ?? []);
	const statusLabel: Record<string, string> = {
		considering: 'Diestimasi',
		contacted: 'Dihubungi',
		shortlisted: 'Kandidat',
		selected: 'Dipilih',
		rejected: 'Ditolak'
	};
	const quoteStatus: Record<string, string> = {
		draft: 'Draf',
		active: 'Aktif',
		selected: 'Dipilih',
		expired: 'Kedaluwarsa',
		rejected: 'Ditolak'
	};
	let vendorDialog: HTMLDialogElement | undefined = $state();
	let quoteDialog: HTMLDialogElement | undefined = $state();
	let quoteVendorId = $state('');
	const openQuote = (id: string) => {
		quoteVendorId = id;
		quoteDialog?.showModal();
	};
</script>

<div class="flex flex-col gap-gutter-lg">
	<div class="flex flex-wrap items-end justify-between gap-gutter-md">
		<div>
			<h1 class="font-headline text-headline-md text-on-surface">Vendor</h1>
			<p class="font-body text-body-md text-on-surface-variant mt-gutter-xs">
				Simpan kandidat, bandingkan penawaran, lalu pilih harga terbaik.
			</p>
		</div>
		<button type="button" class="btn-primary" onclick={() => vendorDialog?.showModal()}>
			<Icon symbol="add_business" size={18} /><span>Tambah Vendor</span>
		</button>
	</div>

	{#if form?.error}
		<p
			class="rounded-md bg-error-container text-on-error-container font-body text-body-md px-gutter-md py-gutter-sm"
			role="alert"
		>
			{form.error}
		</p>
	{/if}
	{#if form?.ok}
		<p
			class="rounded-md bg-success-container text-on-success-container font-body text-body-md px-gutter-md py-gutter-sm"
		>
			Tersimpan.
		</p>
	{/if}

	<section class="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg">
		{#each vendors as vendor (vendor.id)}
			<article class="surface-card p-gutter-lg flex flex-col gap-gutter-md">
				<header class="flex items-start justify-between gap-gutter-sm">
					<div>
						<h3 class="font-headline text-headline-sm text-on-surface">{vendor.name}</h3>
						<p class="font-body text-body-sm text-on-surface-variant">
							{vendor.category}{vendor.contactName ? ` • ${vendor.contactName}` : ''}{vendor.phone
								? ` • ${vendor.phone}`
								: ''}
						</p>
					</div>
					<span
						class={`pill ${vendor.status === 'selected' ? 'bg-success-container text-on-success-container' : 'bg-surface-container text-on-surface-variant'}`}
					>
						{statusLabel[vendor.status] ?? vendor.status}
					</span>
				</header>

				<div
					class="flex items-center justify-between gap-gutter-sm bg-surface-container-low rounded-md px-gutter-md py-gutter-sm"
				>
					<span class="font-label text-label-md text-on-surface-variant">Penawaran terendah</span>
					<span class="font-title text-title-md text-on-surface tabular-nums whitespace-nowrap">
						{vendor.bestQuote ? formatIdr(Number(vendor.bestQuote)) : 'Belum ada'}
					</span>
				</div>

				{#if (data.quotesByVendor[vendor.id] ?? []).length > 0}
					<ul class="flex flex-col gap-gutter-sm">
						{#each data.quotesByVendor[vendor.id] as quote (quote.id)}
							<li
								class="border border-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-col gap-1"
							>
								<div class="flex items-center justify-between gap-gutter-sm">
									<span class="font-title text-title-sm text-on-surface">{quote.packageName}</span>
									<span class="font-body text-body-md tabular-nums whitespace-nowrap"
										>{formatIdr(quote.quotedAmount)}</span
									>
								</div>
								<div
									class="flex flex-wrap items-center gap-gutter-sm font-body text-body-sm text-on-surface-variant"
								>
									<span
										class={`pill ${quote.status === 'selected' ? 'bg-success-container text-on-success-container' : 'bg-surface-container'}`}
										>{quoteStatus[quote.status] ?? quote.status}</span
									>
									{#if quote.validUntil}<span
											>Berlaku s/d {formatShortDate(new Date(quote.validUntil))}</span
										>{/if}
									{#if quote.additionalCosts}<span
											>+ {formatIdr(quote.additionalCosts)} biaya tambahan</span
										>{/if}
								</div>
								{#if quote.status !== 'selected'}
									<form method="POST" action="?/selectQuote" use:enhance class="pt-1">
										<input type="hidden" name="vendorId" value={vendor.id} />
										<input type="hidden" name="id" value={quote.id} />
										<button
											type="submit"
											class="font-label text-label-md text-primary hover:underline"
											>Pilih penawaran ini</button
										>
									</form>
								{/if}
							</li>
						{/each}
					</ul>
				{:else}
					<p class="font-body text-body-sm text-on-surface-variant">
						Belum ada penawaran tercatat.
					</p>
				{/if}

				<button type="button" class="btn-outline self-start" onclick={() => openQuote(vendor.id)}>
					<Icon symbol="request_quote" size={18} /><span>Tambah Penawaran</span>
				</button>
			</article>
		{:else}
			<div class="surface-card xl:col-span-2">
				<EmptyState
					icon="storefront"
					title="Belum ada vendor"
					message="Tambahkan 2-3 kandidat per kategori, lalu catat penawaran paket untuk membandingkan harga."
					actionLabel="Tambah Vendor Pertama"
					onaction={() => vendorDialog?.showModal()}
				/>
			</div>
		{/each}
	</section>
</div>

<dialog
	bind:this={vendorDialog}
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="vendor-dialog-title"
>
	<form method="POST" action="?/addVendor" use:enhance>
		<div class="dialog-header">
			<h3 id="vendor-dialog-title" class="font-headline text-headline-sm text-on-surface">
				Vendor baru
			</h3>
			<button
				type="button"
				class="icon-btn dialog-close"
				aria-label="Tutup"
				onclick={() => vendorDialog?.close()}
			>
				<Icon symbol="close" size={20} />
			</button>
		</div>
		<div class="dialog-body">
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
				<div>
					<label class="field-label" for="v-name"
						>Nama vendor <span class="required-mark">*</span></label
					>
					<input
						class="field"
						id="v-name"
						name="name"
						required
						aria-required="true"
						maxlength={120}
					/>
				</div>
				<div>
					<label class="field-label" for="v-cat">Kategori</label>
					<select class="field" id="v-cat" name="category">
						{#each data.categories ?? [] as category (category.id)}
							<option value={category.name}>{category.name}</option>
						{/each}
						<option value="Lainnya">Lainnya</option>
					</select>
				</div>
				<div>
					<label class="field-label" for="v-contact">Narahubung</label>
					<input class="field" id="v-contact" name="contactName" maxlength={80} />
				</div>
				<div>
					<label class="field-label" for="v-phone">Telepon</label>
					<input class="field" id="v-phone" name="phone" maxlength={40} inputmode="tel" />
				</div>
				<div>
					<label class="field-label" for="v-email">Email</label>
					<input class="field" id="v-email" name="email" type="email" maxlength={120} />
				</div>
				<div>
					<label class="field-label" for="v-status">Status</label>
					<select class="field" id="v-status" name="status">
						<option value="considering">Diestimasi</option>
						<option value="contacted">Dihubungi</option>
						<option value="shortlisted">Kandidat</option>
						<option value="selected">Dipilih</option>
					</select>
				</div>
			</div>
		</div>
		<div class="dialog-footer">
			<button type="button" class="btn-outline" onclick={() => vendorDialog?.close()}>Batal</button>
			<button type="submit" class="btn-primary">Simpan vendor</button>
		</div>
	</form>
</dialog>

<dialog
	bind:this={quoteDialog}
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="quote-dialog-title"
>
	<form method="POST" action="?/addQuote" use:enhance>
		<div class="dialog-header">
			<h3 id="quote-dialog-title" class="font-headline text-headline-sm text-on-surface">
				Penawaran baru
			</h3>
			<button
				type="button"
				class="icon-btn dialog-close"
				aria-label="Tutup"
				onclick={() => quoteDialog?.close()}
			>
				<Icon symbol="close" size={20} />
			</button>
		</div>
		<div class="dialog-body">
			<input type="hidden" name="vendorId" value={quoteVendorId} />
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
				<div class="sm:col-span-2">
					<label class="field-label" for="q-package"
						>Nama paket <span class="required-mark">*</span></label
					>
					<input
						class="field"
						id="q-package"
						name="packageName"
						required
						aria-required="true"
						maxlength={120}
					/>
				</div>
				<div>
					<label class="field-label" for="q-amount"
						>Harga penawaran <span class="required-mark">*</span></label
					>
					<CurrencyInput
						id="q-amount"
						name="quotedAmount"
						required
						placeholder="15.000.000"
						ariaLabel="Harga penawaran dalam rupiah"
					/>
				</div>
				<div>
					<label class="field-label" for="q-extra">Biaya tambahan</label>
					<CurrencyInput
						id="q-extra"
						name="additionalCosts"
						placeholder="0"
						ariaLabel="Biaya tambahan dalam rupiah"
					/>
				</div>
				<div>
					<label class="field-label" for="q-date">Tanggal penawaran</label>
					<input class="field" id="q-date" name="quoteDate" type="date" />
				</div>
				<div>
					<label class="field-label" for="q-valid">Berlaku sampai</label>
					<input class="field" id="q-valid" name="validUntil" type="date" />
				</div>
				<div class="sm:col-span-2">
					<label class="field-label" for="q-included">Termasuk</label>
					<input class="field" id="q-included" name="includedServices" maxlength={400} />
				</div>
				<div class="sm:col-span-2">
					<label class="field-label" for="q-excluded">Tidak termasuk</label>
					<input class="field" id="q-excluded" name="excludedServices" maxlength={400} />
				</div>
			</div>
		</div>
		<div class="dialog-footer">
			<button type="button" class="btn-outline" onclick={() => quoteDialog?.close()}>Batal</button>
			<button type="submit" class="btn-primary">Simpan penawaran</button>
		</div>
	</form>
</dialog>
