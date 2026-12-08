<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import CurrencyInput from '$lib/components/CurrencyInput.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { backdropClose } from '$lib/actions/backdrop-close';
	import { closeOnOutsideClick } from '$lib/actions/close-on-outside-click';
	import {
		formatIdr,
		formatShortDate,
		shortUrlLabel,
		toDateInputValue,
		urlOrNull
	} from '$lib/format';

	let { data, form }: { data: any; form: any } = $props();

	const items = $derived(data.items ?? []);
	const categories = $derived(data.categories ?? []);
	const s = $derived(data.summary ?? { plannedTotal: 0, committedTotal: 0, paidTotal: 0 });
	let statusFilter = $state('all');
	const visible = $derived(
		items.filter(
			(item: any) =>
				(!data.categoryFilter || item.categoryId === data.categoryFilter) &&
				(statusFilter === 'all' || item.status === statusFilter)
		)
	);
	const pct = (part: number, whole: number) =>
		whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
	const sources = $derived(data.sources ?? []);
	const totalBalance = $derived(
		sources.reduce((sum: number, src: any) => sum + (src.balance ?? 0), 0)
	);
	const payStatus: Record<string, string> = {
		unpaid: 'Belum Bayar',
		partial: 'Sebagian',
		paid: 'Lunas'
	};
	const countFor = (categoryId: string | null) =>
		items.filter(
			(item: any) => (!categoryId || item.categoryId === categoryId) && item.status !== 'cancelled'
		).length;
	const activeCategory = $derived(
		categories.find((c: any) => c.categoryId === data.categoryFilter) ?? null
	);
	const filtered = $derived(Boolean(data.categoryFilter) || statusFilter !== 'all');

	let categoryDialog: HTMLDialogElement | undefined = $state();
	let itemDialog: HTMLDialogElement | undefined = $state();
	let editing: any | null = $state();
	let categoryListDialog: HTMLDialogElement | undefined = $state();

	function openEdit(item: any) {
		editing = item;
		itemDialog?.showModal();
	}
	function closeItemDialog() {
		itemDialog?.close();
		editing = null;
	}

	const cards = $derived([
		{
			label: 'Total Rencana',
			value: s.plannedTotal,
			sub: `${items.length} item • ${categories.length} kategori`
		},
		{
			label: 'Total Komitmen',
			value: s.committedTotal,
			sub: `${pct(s.committedTotal, s.plannedTotal)}% dari rencana`
		},
		{
			label: 'Sudah Dibayar',
			value: s.paidTotal,
			sub: `${pct(s.paidTotal, s.plannedTotal)}% dari rencana`
		},
		{
			label: 'Sisa Rencana',
			value: Math.max(s.plannedTotal - s.paidTotal, 0),
			sub: `Dana Siap ${formatIdr(totalBalance)}`
		}
	]);
</script>

<div class="flex flex-col gap-gutter-lg">
	<div class="flex flex-wrap items-end justify-between gap-gutter-md">
		<div>
			<h1 class="font-headline text-headline-md text-on-surface">Rencana Anggaran</h1>
			<p class="font-body text-body-md text-on-surface-variant mt-gutter-xs">
				Rencanakan per kategori, bandingkan komitmen vendor, dan pantau realisasi.
			</p>
		</div>
		<div class="flex flex-wrap gap-gutter-sm">
			<a href="/transaksi" class="btn-outline">Lihat Transaksi</a>
			<button type="button" class="btn-outline" onclick={() => categoryDialog?.showModal()}>
				<Icon symbol="create_new_folder" size={18} /><span>Kategori</span>
			</button>
			<button type="button" class="btn-primary" onclick={() => itemDialog?.showModal()}>
				<Icon symbol="add" size={18} /><span>Tambah Item</span>
			</button>
		</div>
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
			Perubahan tersimpan.
		</p>
	{/if}

	<!-- KPI strip: identical internal layout so every amount shares one baseline -->
	<section
		aria-label="Ringkasan Anggaran"
		class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
	>
		{#each cards as card (card.label)}
			<article class="surface-card p-gutter-lg flex flex-col gap-gutter-xs">
				<p class="font-label text-label-md text-on-surface-variant">{card.label}</p>
				<p class="font-headline text-headline-sm text-on-surface tabular-nums whitespace-nowrap">
					{formatIdr(card.value)}
				</p>
				<p class="font-body text-body-sm text-on-surface-variant tabular-nums">{card.sub}</p>
			</article>
		{/each}
	</section>

	<section class="flex flex-col gap-gutter-lg items-start">
		<div class="surface-card w-full flex flex-col">
			<!-- Visible filters: categories, status, category summary -->
			<div
				class="flex flex-col gap-gutter-sm px-gutter-md lg:px-gutter-lg py-gutter-md border-b border-outline-variant"
			>
				<div class="flex items-center gap-gutter-sm overflow-x-auto pb-1">
					<a
						href="/anggaran"
						class="pill shrink-0 min-h-11 px-gutter-md"
						class:bg-primary={!data.categoryFilter}
						class:text-on-primary={!data.categoryFilter}
						class:bg-surface-container={Boolean(data.categoryFilter)}
						class:text-on-surface-variant={Boolean(data.categoryFilter)}
					>
						Semua ({countFor(null)})
					</a>
					{#each categories as category (category.categoryId)}
						{@const active = data.categoryFilter === category.categoryId}
						<a
							href={`/anggaran?kategori=${category.categoryId}`}
							class="pill shrink-0 min-h-11 px-gutter-md"
							class:bg-primary={active}
							class:text-on-primary={active}
							class:bg-surface-container={!active}
							class:text-on-surface-variant={!active}
							aria-current={active ? 'page' : undefined}
						>
							{category.name} ({countFor(category.categoryId)})
						</a>
					{/each}
				</div>
				<div class="flex flex-wrap items-end justify-between gap-gutter-sm">
					<div class="flex flex-wrap items-end gap-gutter-sm">
						<div class="w-48">
							<label class="field-label" for="item-status-filter">Status item</label>
							<select class="field" id="item-status-filter" bind:value={statusFilter}>
								<option value="all">Semua status ({items.length})</option>
								<option value="planned">Direncanakan</option>
								<option value="confirmed">Terkonfirmasi</option>
								<option value="cancelled">Dibatalkan</option>
							</select>
						</div>
						{#if filtered}
							<a href="/anggaran" class="btn-outline">Hapus filter</a>
						{/if}
					</div>
					<button
						type="button"
						class="btn-outline"
						aria-haspopup="dialog"
						onclick={() => categoryListDialog?.showModal()}
					>
						<Icon symbol="list_alt" size={18} /><span>Ringkasan Kategori</span>
					</button>
				</div>
			</div>

			<div
				class="hidden md:grid grid-cols-12 gap-gutter-sm px-gutter-lg py-gutter-sm border-b border-outline-variant font-label text-label-md text-on-surface-variant"
			>
				<span class="col-span-5">Item</span>
				<span class="col-span-2 text-right">Rencana</span>
				<span class="col-span-2 text-right">Dibayar</span>
				<span class="col-span-2">Status</span>
				<span class="col-span-1"></span>
			</div>
			<ul class="divide-y divide-outline-variant">
				{#each visible as item (item.id)}
					<li
						class="px-gutter-md lg:px-gutter-lg py-gutter-md hover:bg-surface-container-low transition-colors last:rounded-b-[15px]"
					>
						<div class="grid grid-cols-[1fr_auto] md:grid-cols-12 gap-gutter-sm md:items-center">
							<div class="md:col-span-5 max-md:row-start-1 max-md:col-start-1 min-w-0">
								<p class="font-title text-title-sm text-on-surface break-words">{item.title}</p>
								<p class="font-body text-body-sm text-on-surface-variant">
									{item.categoryName}{item.vendorName ? ` • ${item.vendorName}` : ''}{item.dueDate
										? ` • ${formatShortDate(new Date(item.dueDate))}`
										: ''}
								</p>
								{#if item.description}
									{@const href = urlOrNull(item.description)}
									{#if href}
										<a
											{href}
											target="_blank"
											rel="noopener noreferrer"
											class="font-body text-body-sm text-blue-700 underline decoration-blue-700/40 underline-offset-2 hover:text-blue-900"
										>
											{shortUrlLabel(href)}
										</a>
									{:else}
										<p class="font-body text-body-sm text-on-surface-variant">
											{item.description}
										</p>
									{/if}
								{/if}
							</div>
							<div
								class="md:col-span-2 md:text-right font-body text-body-md tabular-nums whitespace-nowrap max-md:col-span-2"
							>
								{formatIdr(item.plannedAmount)}
							</div>
							<div
								class="md:col-span-2 md:text-right font-body text-body-md tabular-nums whitespace-nowrap max-md:col-span-2"
							>
								{formatIdr(item.paidAmount)}
								<div
									class="w-full h-1.5 rounded-full bg-surface-container-high mt-1 overflow-hidden md:hidden"
								>
									<div
										class="bg-primary h-full"
										style={`width:${Math.min(pct(item.paidAmount, item.plannedAmount), 100)}%`}
									></div>
								</div>
							</div>
							<div class="md:col-span-2 flex flex-wrap gap-1 max-md:col-span-2">
								<span class="pill bg-surface-container text-on-surface-variant"
									>{payStatus[item.paymentStatus] ?? item.paymentStatus}</span
								>
								{#if item.status === 'cancelled'}
									<span class="pill bg-error-container text-on-error-container">Batal</span>
								{/if}
							</div>
							<div
								class="md:col-span-1 flex md:justify-end gap-1 max-md:row-start-1 max-md:col-start-2"
							>
								<details class="relative" use:closeOnOutsideClick>
									<summary class="icon-btn" aria-label="Ubah item"
										><Icon symbol="more_vert" size={18} /></summary
									>
									<div class="absolute right-0 z-50 mt-1 w-44 surface-card p-1 flex flex-col">
										<a class="menu-item" href={`/transaksi?item=${item.id}#catat`}
											>Catat pembayaran</a
										>
										<button class="menu-item" type="button" onclick={() => openEdit(item)}
											>Ubah detail</button
										>
										<form method="POST" action="?/cancelItem" use:enhance>
											<input type="hidden" name="id" value={item.id} />
											<button class="menu-item text-error" type="submit">Batalkan item</button>
										</form>
									</div>
								</details>
							</div>
						</div>
					</li>
				{:else}
					<li>
						{#if items.length === 0}
							<EmptyState
								icon="account_balance_wallet"
								title="Belum ada item anggaran"
								message="Buat item pertama: tentukan kategori, rencana biaya, dan tenggat bayarnya."
								actionLabel="Tambah Item Anggaran"
								onaction={() => itemDialog?.showModal()}
							/>
						{:else}
							<EmptyState
								icon="search_off"
								title="Tidak ada item pada filter ini"
								message={activeCategory
									? `Belum ada item di kategori ${activeCategory.name}.`
									: 'Coba ubah filter status atau tampilkan semua item.'}
								secondaryLabel="Tampilkan semua"
								secondaryHref="/anggaran"
							/>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	</section>
</div>

<dialog
	bind:this={categoryDialog}
	id="form-kategori"
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="kategori-dialog-title"
>
	<form method="POST" action="?/addCategory" use:enhance>
		<div class="dialog-header">
			<h3 id="kategori-dialog-title" class="font-headline text-headline-sm text-on-surface">
				Kategori baru
			</h3>
			<button
				type="button"
				class="icon-btn dialog-close"
				aria-label="Tutup"
				onclick={() => categoryDialog?.close()}
			>
				<Icon symbol="close" size={20} />
			</button>
		</div>
		<div class="dialog-body">
			<div>
				<label class="field-label" for="cat-name"
					>Nama kategori <span class="required-mark">*</span></label
				>
				<input
					class="field"
					id="cat-name"
					name="name"
					required
					aria-required="true"
					maxlength={80}
					placeholder="Dekorasi, Catering, ..."
				/>
			</div>
		</div>
		<div class="dialog-footer">
			<button type="button" class="btn-outline" onclick={() => categoryDialog?.close()}
				>Batal</button
			>
			<button type="submit" class="btn-primary">Simpan</button>
		</div>
	</form>
</dialog>

<dialog
	bind:this={itemDialog}
	id="form-item"
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="item-dialog-title"
>
	<form
		method="POST"
		action={editing ? '?/updateItem' : '?/addItem'}
		use:enhance={() =>
			async ({ update }) => {
				await update();
				closeItemDialog();
			}}
	>
		<div class="dialog-header">
			<h3 id="item-dialog-title" class="font-headline text-headline-sm text-on-surface">
				{editing ? 'Ubah item anggaran' : 'Item anggaran baru'}
			</h3>
			<button
				type="button"
				class="icon-btn dialog-close"
				aria-label="Tutup"
				onclick={closeItemDialog}
			>
				<Icon symbol="close" size={20} />
			</button>
		</div>
		<div class="dialog-body">
			{#if editing}<input type="hidden" name="id" value={editing.id} />{/if}
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
				<div class="sm:col-span-2">
					<label class="field-label" for="item-title"
						>Nama item <span class="required-mark">*</span></label
					>
					<input
						class="field"
						id="item-title"
						name="title"
						required
						aria-required="true"
						maxlength={120}
						value={editing?.title ?? ''}
					/>
				</div>
				<div>
					<label class="field-label" for="item-category"
						>Kategori <span class="required-mark">*</span></label
					>
					<select
						class="field"
						id="item-category"
						name="categoryId"
						required
						aria-required="true"
						value={editing?.categoryId ?? ''}
					>
						<option value="" disabled>Pilih kategori...</option>
						{#each categories as category (category.categoryId)}
							<option value={category.categoryId}>{category.name}</option>
						{/each}
					</select>
				</div>
				<div>
					<label class="field-label" for="item-vendor">Vendor (opsional)</label>
					<select class="field" id="item-vendor" name="vendorId" value={editing?.vendorId ?? ''}>
						<option value="">Tanpa vendor</option>
						{#each data.vendors ?? [] as vendor (vendor.id)}
							<option value={vendor.id}>{vendor.name}</option>
						{/each}
					</select>
				</div>
				<div>
					<label class="field-label" for="item-planned"
						>Rencana biaya <span class="required-mark">*</span></label
					>
					<CurrencyInput
						id="item-planned"
						name="plannedAmount"
						required
						placeholder="15.000.000"
						ariaLabel="Rencana biaya dalam rupiah"
						value={editing ? String(editing.plannedAmount) : ''}
					/>
				</div>
				<div>
					<label class="field-label" for="item-committed">Komitmen biaya (opsional)</label>
					<CurrencyInput
						id="item-committed"
						name="committedAmount"
						placeholder="0"
						ariaLabel="Komitmen biaya dalam rupiah"
						value={editing?.committedAmount != null ? String(editing.committedAmount) : ''}
					/>
				</div>
				<div>
					<label class="field-label" for="item-due">Tenggat bayar</label>
					<input
						class="field"
						id="item-due"
						name="dueDate"
						type="date"
						value={editing?.dueDate ? toDateInputValue(new Date(editing.dueDate)) : ''}
					/>
				</div>
				<div>
					<label class="field-label" for="item-status">Status</label>
					<select class="field" id="item-status" name="status" value={editing?.status ?? 'planned'}>
						<option value="planned">Direncanakan</option>
						<option value="confirmed">Terkonfirmasi</option>
						{#if editing?.status === 'cancelled'}<option value="cancelled">Dibatalkan</option>{/if}
					</select>
				</div>
				<div class="sm:col-span-2">
					<label class="field-label" for="item-desc">Catatan</label>
					<input
						class="field"
						id="item-desc"
						name="description"
						maxlength={400}
						value={editing?.description ?? ''}
					/>
				</div>
			</div>
		</div>
		<div class="dialog-footer">
			<button type="button" class="btn-outline" onclick={closeItemDialog}>Batal</button>
			<button type="submit" class="btn-primary">Simpan item</button>
		</div>
	</form>
</dialog>

<dialog
	bind:this={categoryListDialog}
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="kategori-list-title"
>
	<div class="dialog-header">
		<div>
			<h3 id="kategori-list-title" class="font-headline text-headline-sm text-on-surface">
				Ringkasan Kategori
			</h3>
			<p class="font-body text-body-sm text-on-surface-variant">
				Rencana per kategori dari total {formatIdr(s.plannedTotal)}.
			</p>
		</div>
		<button
			type="button"
			class="icon-btn dialog-close"
			aria-label="Tutup"
			onclick={() => categoryListDialog?.close()}
		>
			<Icon symbol="close" size={20} />
		</button>
	</div>
	<div class="dialog-body gap-0">
		<ul class="divide-y divide-outline-variant">
			<li>
				<a
					href="/anggaran"
					class="cat-row"
					class:bg-surface-container={!data.categoryFilter}
					onclick={() => categoryListDialog?.close()}
				>
					<span class="font-title text-title-sm">Semua kategori</span>
					<span class="tabular-nums whitespace-nowrap">{formatIdr(s.plannedTotal)}</span>
				</a>
			</li>
			{#each categories as category (category.categoryId)}
				<li>
					<a
						href={`/anggaran?kategori=${category.categoryId}`}
						class="cat-row"
						class:bg-surface-container={data.categoryFilter === category.categoryId}
						onclick={() => categoryListDialog?.close()}
					>
						<span class="flex flex-col min-w-0">
							<span class="font-title text-title-sm">{category.name}</span>
							<span class="font-body text-body-xs text-on-surface-variant"
								>{pct(category.planned, s.plannedTotal)}% dari total rencana</span
							>
						</span>
						<span class="tabular-nums whitespace-nowrap">{formatIdr(category.planned)}</span>
					</a>
				</li>
			{/each}
		</ul>
	</div>
	<div class="dialog-footer">
		<button type="button" class="btn-outline" onclick={() => categoryListDialog?.close()}
			>Tutup</button
		>
	</div>
</dialog>
