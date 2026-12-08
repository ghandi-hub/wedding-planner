<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import { backdropClose } from '$lib/actions/backdrop-close';
	import { formatIdr, formatShortDate, toDateInputValue } from '$lib/format';

	let { data, form }: { data: any; form: any } = $props();

	const payments = $derived(data.payments ?? []);
	const items = $derived(data.items ?? []);
	const s = $derived(data.summary ?? { plannedTotal: 0, committedTotal: 0, paidTotal: 0 });
	const totalThisMonth = $derived(
		payments.reduce((sum: number, p: any) => {
			const paid = new Date(p.paidAt);
			const now = new Date();
			return paid.getFullYear() === now.getFullYear() && paid.getMonth() === now.getMonth()
				? sum + p.amount
				: sum;
		}, 0)
	);
	let dialog: HTMLDialogElement | undefined = $state();
	let sourceDialog: HTMLDialogElement | undefined = $state();
	let editDialog: HTMLDialogElement | undefined = $state();
	let ownership = $state<'shared' | 'individual'>('shared');
	let editId = $state('');
	let editName = $state('');
	let editOwnership = $state<'shared' | 'individual'>('shared');
	let editOwner = $state('');
	let editOpening = $state('');
	let editNotes = $state('');
	const openEdit = (source: any) => {
		editId = source.id;
		editName = source.name;
		editOwnership = source.ownershipType === 'individual' ? 'individual' : 'shared';
		editOwner = source.ownerUserId ?? '';
		editOpening = String(source.openingBalanceAmount ?? 0);
		editNotes = source.notes ?? '';
		editDialog?.showModal();
	};
	const sources = $derived(data.sources ?? []);
	const members = $derived(data.members ?? []);
	const today = new Date();

	const methodLabel: Record<string, string> = {
		transfer: 'Transfer',
		cash: 'Tunai',
		card: 'Kartu',
		qris: 'QRIS',
		other: 'Lainnya'
	};
</script>

<div class="flex flex-col gap-gutter-lg">
	<div class="flex flex-wrap items-end justify-between gap-gutter-md">
		<div>
			<h2 class="font-headline text-headline-md text-on-surface">Pembayaran</h2>
			<p class="font-body text-body-md text-on-surface-variant mt-gutter-xs">
				Tiap pembayaran terhubung ke satu item anggaran dan satu sumber dana.
			</p>
		</div>
		<button type="button" class="btn-primary" onclick={() => dialog?.showModal()}>
			<Icon symbol="add" size={18} /><span>Catat Pembayaran</span>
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
			{form.source ? 'Sumber dana tersimpan.' : 'Pembayaran tersimpan.'}
		</p>
	{/if}

	<section class="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
		<article class="surface-card p-gutter-lg">
			<p class="font-label text-label-md text-on-surface-variant">Total Dibayar</p>
			<p class="font-headline text-headline-md text-on-surface tabular-nums mt-gutter-xs">
				{formatIdr(s.paidTotal)}
			</p>
		</article>
		<article class="surface-card p-gutter-lg">
			<p class="font-label text-label-md text-on-surface-variant">Bulan Ini</p>
			<p class="font-headline text-headline-md text-on-surface tabular-nums mt-gutter-xs">
				{formatIdr(totalThisMonth)}
			</p>
		</article>
		<article class="surface-card p-gutter-lg">
			<p class="font-label text-label-md text-on-surface-variant">Sisa Tagihan</p>
			<p class="font-headline text-headline-md text-on-surface tabular-nums mt-gutter-xs">
				{formatIdr(Math.max(s.committedTotal - s.paidTotal, 0))}
			</p>
		</article>
	</section>

	<section class="surface-card p-gutter-lg flex flex-col gap-gutter-md">
		<div class="flex flex-wrap items-center justify-between gap-gutter-sm">
			<div>
				<h3 class="font-headline text-headline-sm text-on-surface">Sumber Dana</h3>
				<p class="font-body text-body-sm text-on-surface-variant">
					Rekening atau kas yang dipakai membayar. Dipilih saat mencatat pembayaran.
				</p>
			</div>
			<button type="button" class="btn-outline" onclick={() => sourceDialog?.showModal()}>
				<Icon symbol="add" size={18} /><span>Tambah Sumber Dana</span>
			</button>
		</div>
		{#if sources.length === 0}
			<p class="font-body text-body-md text-on-surface-variant">
				Belum ada sumber dana. Tambahkan dulu supaya bisa dipilih saat mencatat pembayaran.
			</p>
		{:else}
			<ul class="flex flex-wrap gap-gutter-sm">
				{#each sources as source (source.id)}
					<li
						class="flex items-center gap-gutter-sm rounded-md bg-surface-container-low px-gutter-md py-gutter-sm"
					>
						<Icon symbol="savings" size={18} />
						<div>
							<p class="font-title text-title-sm text-on-surface">{source.name}</p>
							<p class="font-body text-body-sm text-on-surface-variant">
								{source.ownershipType === 'individual'
									? `Pribadi${source.ownerName ? ` • ${source.ownerName}` : ''}`
									: 'Bersama'}
								• Saldo {formatIdr(source.balance ?? 0)}
							</p>
						</div>
						<div class="flex items-center gap-1 ml-auto">
							<button
								type="button"
								class="icon-btn"
								aria-label={`Edit ${source.name}`}
								title="Edit"
								onclick={() => openEdit(source)}
							>
								<Icon symbol="edit" size={18} />
							</button>
							<form method="POST" action="?/archiveSource" use:enhance>
								<input type="hidden" name="id" value={source.id} />
								<button
									type="submit"
									class="icon-btn"
									aria-label={`Arsipkan ${source.name}`}
									title="Arsipkan"
								>
									<Icon symbol="delete" size={18} />
								</button>
							</form>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<section class="surface-card overflow-hidden">
		<div
			class="hidden md:grid grid-cols-12 gap-gutter-sm px-gutter-lg py-gutter-sm border-b border-outline-variant font-label text-label-md text-on-surface-variant"
		>
			<span class="col-span-2">Tanggal</span>
			<span class="col-span-4">Item</span>
			<span class="col-span-2 text-right">Nominal</span>
			<span class="col-span-3">Metode & Sumber</span>
			<span class="col-span-1"></span>
		</div>
		<ul class="divide-y divide-outline-variant">
			{#each payments as payment (payment.id)}
				<li
					class="px-gutter-md lg:px-gutter-lg py-gutter-md flex items-center gap-gutter-sm hover:bg-surface-container-low transition-colors"
				>
					<span
						class="hidden md:block md:col-span-2 font-body text-body-sm text-on-surface-variant tabular-nums w-20 shrink-0"
					>
						{formatShortDate(new Date(payment.paidAt))}
					</span>
					<div class="min-w-0 flex-1 md:flex-none md:w-1/3">
						<p class="font-title text-title-sm text-on-surface truncate">
							{payment.budgetItemTitle}
						</p>
						<p class="font-body text-body-sm text-on-surface-variant truncate">
							{payment.payerName ?? 'Pembayar belum dicatat'}{payment.notes
								? ` • ${payment.notes}`
								: ''}
						</p>
					</div>
					<span class="font-body text-body-md text-on-surface tabular-nums shrink-0"
						>{formatIdr(payment.amount)}</span
					>
					<span
						class="hidden md:inline font-body text-body-sm text-on-surface-variant md:w-1/4 shrink-0 truncate"
					>
						{payment.paymentMethod
							? (methodLabel[payment.paymentMethod] ?? payment.paymentMethod)
							: 'Metode belum diisi'} • {payment.fundingSourceName ?? 'Sumber dana belum diisi'}
					</span>
					<form method="POST" action="?/deletePayment" use:enhance class="shrink-0">
						<input type="hidden" name="id" value={payment.id} />
						<button type="submit" class="icon-btn" aria-label="Hapus pembayaran" title="Hapus">
							<Icon symbol="delete" size={18} />
						</button>
					</form>
				</li>
			{:else}
				<li
					class="px-gutter-lg py-gutter-xl text-center font-body text-body-md text-on-surface-variant"
				>
					Belum ada pembayaran tercatat.
				</li>
			{/each}
		</ul>
	</section>
</div>

<dialog bind:this={dialog} class="dialog" use:backdropClose>
	<form method="POST" action="?/addPayment" use:enhance class="flex flex-col gap-gutter-md">
		<h3 class="font-headline text-headline-sm text-on-surface">Catat pembayaran</h3>
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
			<div class="sm:col-span-2">
				<label class="field-label" for="pay-item">Item anggaran</label>
				<select class="field" id="pay-item" name="budgetItemId" required>
					{#each items as item (item.id)}
						<option value={item.id}>{item.title} ({item.categoryName})</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="field-label" for="pay-amount">Nominal (Rp)</label>
				<input
					class="field tabular-nums"
					id="pay-amount"
					name="amount"
					inputmode="numeric"
					required
					placeholder="2500000"
				/>
			</div>
			<div>
				<label class="field-label" for="pay-date">Tanggal bayar</label>
				<input
					class="field"
					id="pay-date"
					name="paidAt"
					type="date"
					required
					value={toDateInputValue(today)}
				/>
			</div>
			<div>
				<label class="field-label" for="pay-source">Sumber dana</label>
				<select class="field" id="pay-source" name="fundingSourceId">
					<option value="">Belum ditentukan</option>
					{#each data.sources ?? [] as source (source.id)}
						<option value={source.id}>{source.name}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="field-label" for="pay-method">Metode</label>
				<select class="field" id="pay-method" name="paymentMethod">
					<option value="transfer">Transfer</option>
					<option value="cash">Tunai</option>
					<option value="card">Kartu</option>
					<option value="qris">QRIS</option>
					<option value="other">Lainnya</option>
				</select>
			</div>
			<div class="sm:col-span-2">
				<label class="field-label" for="pay-ref">Nomor referensi</label>
				<input class="field" id="pay-ref" name="referenceNumber" maxlength={80} />
			</div>
			<div class="sm:col-span-2">
				<label class="field-label" for="pay-notes">Catatan</label>
				<input class="field" id="pay-notes" name="notes" maxlength={400} />
			</div>
		</div>
		<div class="flex justify-end gap-gutter-sm">
			<button type="button" class="btn-outline" onclick={() => dialog?.close()}>Batal</button>
			<button type="submit" class="btn-primary">Simpan pembayaran</button>
		</div>
	</form>
</dialog>

<dialog bind:this={sourceDialog} class="dialog" use:backdropClose>
	<form
		method="POST"
		action="?/addSource"
		use:enhance={() =>
			async ({ update }) => {
				await update();
				sourceDialog?.close();
			}}
		class="flex flex-col gap-gutter-md"
	>
		<h3 class="font-headline text-headline-sm text-on-surface">Tambah sumber dana</h3>
		<div class="flex flex-col gap-gutter-md">
			<div>
				<label class="field-label" for="src-name">Nama sumber</label>
				<input
					class="field"
					id="src-name"
					name="name"
					required
					maxlength={80}
					placeholder="Rekening BCA"
				/>
			</div>
			<div>
				<label class="field-label" for="src-opening">Saldo awal (Rp)</label>
				<input
					class="field tabular-nums"
					id="src-opening"
					name="openingBalanceAmount"
					inputmode="numeric"
					placeholder="0"
				/>
			</div>
			<div>
				<label class="field-label" for="src-ownership">Kepemilikan</label>
				<select class="field" id="src-ownership" name="ownershipType" bind:value={ownership}>
					<option value="shared">Bersama</option>
					<option value="individual">Pribadi</option>
				</select>
			</div>
			{#if ownership === 'individual'}
				<div>
					<label class="field-label" for="src-owner">Pemilik</label>
					<select class="field" id="src-owner" name="ownerUserId">
						{#each members as member (member.id)}
							<option value={member.id}>{member.name ?? member.email}</option>
						{/each}
					</select>
				</div>
			{/if}
			<div>
				<label class="field-label" for="src-notes">Catatan</label>
				<input class="field" id="src-notes" name="notes" maxlength={400} />
			</div>
		</div>
		<div class="flex justify-end gap-gutter-sm">
			<button type="button" class="btn-outline" onclick={() => sourceDialog?.close()}>Batal</button>
			<button type="submit" class="btn-primary">Simpan sumber dana</button>
		</div>
	</form>
</dialog>

<dialog bind:this={editDialog} class="dialog" use:backdropClose>
	{#if editId}
		<form
			method="POST"
			action="?/updateSource"
			use:enhance={() =>
				async ({ update }) => {
					await update();
					editDialog?.close();
				}}
			class="flex flex-col gap-gutter-md"
		>
			<h3 class="font-headline text-headline-sm text-on-surface">Edit sumber dana</h3>
			<input type="hidden" name="id" value={editId} />
			<div class="flex flex-col gap-gutter-md">
				<div>
					<label class="field-label" for="edit-name">Nama sumber</label>
					<input
						class="field"
						id="edit-name"
						name="name"
						required
						maxlength={80}
						bind:value={editName}
					/>
				</div>
				<div>
					<label class="field-label" for="edit-opening">Saldo awal (Rp)</label>
					<input
						class="field tabular-nums"
						id="edit-opening"
						name="openingBalanceAmount"
						inputmode="numeric"
						bind:value={editOpening}
					/>
				</div>
				<div>
					<label class="field-label" for="edit-ownership">Kepemilikan</label>
					<select class="field" id="edit-ownership" name="ownershipType" bind:value={editOwnership}>
						<option value="shared">Bersama</option>
						<option value="individual">Pribadi</option>
					</select>
				</div>
				{#if editOwnership === 'individual'}
					<div>
						<label class="field-label" for="edit-owner">Pemilik</label>
						<select class="field" id="edit-owner" name="ownerUserId" bind:value={editOwner}>
							{#each members as member (member.id)}
								<option value={member.id}>{member.name ?? member.email}</option>
							{/each}
						</select>
					</div>
				{/if}
				<div>
					<label class="field-label" for="edit-notes">Catatan</label>
					<input
						class="field"
						id="edit-notes"
						name="notes"
						maxlength={400}
						bind:value={editNotes}
					/>
				</div>
			</div>
			<div class="flex justify-end gap-gutter-sm">
				<button type="button" class="btn-outline" onclick={() => editDialog?.close()}>Batal</button>
				<button type="submit" class="btn-primary">Simpan perubahan</button>
			</div>
		</form>
	{/if}
</dialog>
