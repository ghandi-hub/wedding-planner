<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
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
	const visible = $derived(
		data.categoryFilter ? items.filter((i: any) => i.categoryId === data.categoryFilter) : items
	);
	const pct = (part: number, whole: number) =>
		whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
	const sources = $derived(data.sources ?? []);
	const totalBalance = $derived(
		sources.reduce((sum: number, src: any) => sum + (src.balance ?? 0), 0)
	);
	const itemStatus: Record<string, string> = {
		planned: 'Direncanakan',
		confirmed: 'Terkonfirmasi',
		cancelled: 'Dibatalkan'
	};
	const payStatus: Record<string, string> = {
		unpaid: 'Belum Bayar',
		partial: 'Sebagian',
		paid: 'Lunas'
	};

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
</script>

<div class="flex flex-col gap-gutter-lg">
	<div class="flex flex-wrap items-end justify-between gap-gutter-md">
		<div>
			<h2 class="font-headline text-headline-md text-on-surface">Rencana Anggaran</h2>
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

	<section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
		{#each [{ label: 'Total Rencana', value: s.plannedTotal, sub: `${items.length} item` }, { label: 'Total Komitmen', value: s.committedTotal, sub: `${pct(s.committedTotal, s.plannedTotal)}% dari rencana` }, { label: 'Sudah Dibayar', value: s.paidTotal, sub: `${pct(s.paidTotal, s.plannedTotal)}% dari rencana` }, { label: 'Sisa Rencana', value: Math.max(s.plannedTotal - s.paidTotal, 0), sub: `${sources.length} sumber dana • dana siap ${formatIdr(totalBalance)}` }] as card (card.label)}
			<article class="surface-card p-gutter-lg flex flex-col">
				<p class="font-label text-label-md text-on-surface-variant">{card.label}</p>
				<p class="font-headline text-headline-sm text-on-surface tabular-nums mt-gutter-xs">
					{formatIdr(card.value)}
				</p>
				<p class="font-body text-body-sm text-on-surface-variant mt-1">{card.sub}</p>
				{#if card.label === 'Total Rencana'}
					<button
						type="button"
						class="btn-outline mt-gutter-sm self-start"
						aria-haspopup="dialog"
						onclick={() => categoryListDialog?.showModal()}
					>
						<Icon symbol="category" size={16} />
						<span>Detail Kategori</span>
					</button>
				{/if}
			</article>
		{/each}
	</section>

	<section class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
		<div class="lg:col-span-3 surface-card p-gutter-md flex flex-col gap-gutter-xs">
			<h3 class="font-title text-title-md text-on-surface px-gutter-sm pt-gutter-xs pb-gutter-sm">
				Kategori
			</h3>
			<a href="/anggaran" class="cat-row" class:bg-surface-container={!data.categoryFilter}>
				<span>Semua</span><span class="tabular-nums">{items.length}</span>
			</a>
			{#each categories as category (category.categoryId)}
				<a
					href={`/anggaran?kategori=${category.categoryId}`}
					class="cat-row"
					class:bg-surface-container={data.categoryFilter === category.categoryId}
				>
					<span>{category.name}</span><span class="tabular-nums">{formatIdr(category.planned)}</span
					>
				</a>
			{/each}
		</div>

		<div class="lg:col-span-9 surface-card">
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
							<div class="md:col-span-5 max-md:row-start-1 max-md:col-start-1">
								<p class="font-title text-title-sm text-on-surface">{item.title}</p>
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
								class="md:col-span-2 md:text-right font-body text-body-md tabular-nums max-md:col-span-2"
							>
								{formatIdr(item.plannedAmount)}
							</div>
							<div
								class="md:col-span-2 md:text-right font-body text-body-md tabular-nums max-md:col-span-2"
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
								<details class="relative">
									<summary class="icon-btn" aria-label="Ubah item"
										><Icon symbol="more_vert" size={18} /></summary
									>
									<div class="absolute right-0 z-10 mt-1 w-44 surface-card p-1 flex flex-col">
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
					<li class="px-gutter-lg py-gutter-xl text-center">
						<p class="font-body text-body-md text-on-surface-variant">
							Belum ada item anggaran pada filter ini.
						</p>
					</li>
				{/each}
			</ul>
		</div>
	</section>
</div>

<dialog bind:this={categoryDialog} id="form-kategori" class="dialog">
	<form method="POST" action="?/addCategory" use:enhance class="flex flex-col gap-gutter-md">
		<h3 class="font-headline text-headline-sm text-on-surface">Kategori baru</h3>
		<div>
			<label class="field-label" for="cat-name">Nama kategori</label>
			<input
				class="field"
				id="cat-name"
				name="name"
				required
				maxlength={80}
				placeholder="Dekorasi, Katering, ..."
			/>
		</div>
		<div class="flex justify-end gap-gutter-sm">
			<button type="button" class="btn-outline" onclick={() => categoryDialog?.close()}
				>Batal</button
			>
			<button type="submit" class="btn-primary">Simpan</button>
		</div>
	</form>
</dialog>

<dialog bind:this={itemDialog} id="form-item" class="dialog">
	<form
		method="POST"
		action={editing ? '?/updateItem' : '?/addItem'}
		use:enhance={() =>
			async ({ update }) => {
				await update();
				closeItemDialog();
			}}
		class="flex flex-col gap-gutter-md"
	>
		<h3 class="font-headline text-headline-sm text-on-surface">
			{editing ? 'Ubah item anggaran' : 'Item anggaran baru'}
		</h3>
		{#if editing}<input type="hidden" name="id" value={editing.id} />{/if}
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
			<div class="sm:col-span-2">
				<label class="field-label" for="item-title">Nama item</label>
				<input
					class="field"
					id="item-title"
					name="title"
					required
					maxlength={120}
					value={editing?.title ?? ''}
				/>
			</div>
			<div>
				<label class="field-label" for="item-category">Kategori</label>
				<select
					class="field"
					id="item-category"
					name="categoryId"
					required
					value={editing?.categoryId ?? ''}
				>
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
				<label class="field-label" for="item-planned">Rencana biaya (Rp)</label>
				<input
					class="field tabular-nums"
					id="item-planned"
					name="plannedAmount"
					inputmode="numeric"
					required
					placeholder="15000000"
					value={editing ? String(editing.plannedAmount) : ''}
				/>
			</div>
			<div>
				<label class="field-label" for="item-committed">Komitmen biaya (Rp)</label>
				<input
					class="field tabular-nums"
					id="item-committed"
					name="committedAmount"
					inputmode="numeric"
					placeholder="opsional"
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
		<div class="flex justify-end gap-gutter-sm">
			<button type="button" class="btn-outline" onclick={closeItemDialog}>Batal</button>
			<button type="submit" class="btn-primary">Simpan item</button>
		</div>
	</form>
</dialog>

<dialog bind:this={categoryListDialog} class="dialog">
	<div class="flex flex-col gap-gutter-md">
		<h3 class="font-headline text-headline-sm text-on-surface">Detail kategori</h3>
		<p class="font-body text-body-sm text-on-surface-variant -mt-gutter-sm">
			Rencana per kategori dari total {formatIdr(s.plannedTotal)}.
		</p>
		<ul class="divide-y divide-outline-variant max-h-[50dvh] overflow-y-auto">
			<li>
				<a
					href="/anggaran"
					class="cat-row"
					class:bg-surface-container={!data.categoryFilter}
					onclick={() => categoryListDialog?.close()}
				>
					<span class="font-title text-title-sm">Semua kategori</span>
					<span class="tabular-nums">{formatIdr(s.plannedTotal)}</span>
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
						<span class="flex flex-col">
							<span class="font-title text-title-sm">{category.name}</span>
							<span class="font-body text-body-xs text-on-surface-variant"
								>{pct(category.planned, s.plannedTotal)}% dari total rencana</span
							>
						</span>
						<span class="tabular-nums">{formatIdr(category.planned)}</span>
					</a>
				</li>
			{/each}
		</ul>
		<div class="flex justify-end">
			<button type="button" class="btn-outline" onclick={() => categoryListDialog?.close()}
				>Tutup</button
			>
		</div>
	</div>
</dialog>
