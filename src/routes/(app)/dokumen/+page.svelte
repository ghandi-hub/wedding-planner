<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import { backdropClose } from '$lib/actions/backdrop-close';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { formatShortDate } from '$lib/format';

	let { data, form }: { data: any; form: any } = $props();

	const documents = $derived(data.documents ?? []);
	const sizeLabel = (bytes: number) => {
		if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
		return bytes >= 1024 * 1024
			? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
			: `${Math.max(Math.round(bytes / 1024), 1)} KB`;
	};
	const kindOf = (mime: string) =>
		mime === 'application/pdf' ? 'picture_as_pdf' : mime === 'image/png' ? 'image' : 'photo';
	const totalSize = $derived(documents.reduce((sum: number, doc: any) => sum + doc.fileSize, 0));
	let dialog: HTMLDialogElement | undefined = $state();
</script>

<div class="flex flex-col gap-gutter-lg">
	<div class="flex flex-wrap items-end justify-between gap-gutter-md">
		<div>
			<h1 class="font-headline text-headline-md text-on-surface">Dokumen</h1>
			<p class="font-body text-body-md text-on-surface-variant mt-gutter-xs tabular-nums">
				{#if documents.length === 0}
					0 berkas • Batas 10 MB per berkas
				{:else}
					{documents.length} berkas • {sizeLabel(totalSize)} dari batas 10 MB per berkas
				{/if}
			</p>
		</div>
		<button type="button" class="btn-primary" onclick={() => dialog?.showModal()}>
			<Icon symbol="upload" size={18} /><span>Unggah Dokumen</span>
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
			class="rounded-md bg-success-container text-on-success-container font-body text-body-md px-gutter-sm py-gutter-sm"
		>
			Dokumen tersimpan.
		</p>
	{/if}

	<section class="surface-card overflow-hidden">
		<ul class="divide-y divide-outline-variant">
			{#each documents as doc (doc.id)}
				<li
					class="px-gutter-md lg:px-gutter-lg py-gutter-md flex items-center gap-gutter-md hover:bg-surface-container-low transition-colors"
				>
					<span
						class="w-10 h-10 rounded-md bg-surface-container flex items-center justify-center shrink-0"
					>
						<Icon symbol={kindOf(doc.mimeType)} size={22} />
					</span>
					<div class="min-w-0 flex-1">
						<p class="font-title text-title-sm text-on-surface truncate">{doc.originalFilename}</p>
						<p class="font-body text-body-sm text-on-surface-variant tabular-nums">
							{doc.category} • {sizeLabel(doc.fileSize)} • {formatShortDate(
								new Date(doc.createdAt)
							)}
						</p>
					</div>
					<a href={`/api/documents/${doc.id}`} class="icon-btn" aria-label="Unduh" title="Unduh">
						<Icon symbol="download" size={20} />
					</a>
					<form method="POST" action="?/remove" use:enhance>
						<input type="hidden" name="id" value={doc.id} />
						<button type="submit" class="icon-btn icon-btn-danger" aria-label="Hapus" title="Hapus">
							<Icon symbol="delete" size={20} />
						</button>
					</form>
				</li>
			{:else}
				<li>
					<EmptyState
						icon="folder_open"
						title="Belum ada dokumen"
						message="Unggah kontrak, invoice, atau bukti bayar pertama agar arsip pernikahan lengkap."
						actionLabel="Unggah Dokumen Pertama"
						onaction={() => dialog?.showModal()}
					/>
				</li>
			{/each}
		</ul>
	</section>
</div>

<dialog
	bind:this={dialog}
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="upload-dialog-title"
>
	<form method="POST" action="?/upload" enctype="multipart/form-data" use:enhance>
		<div class="dialog-header">
			<h3 id="upload-dialog-title" class="font-headline text-headline-sm text-on-surface">
				Unggah dokumen
			</h3>
			<button
				type="button"
				class="icon-btn dialog-close"
				aria-label="Tutup"
				onclick={() => dialog?.close()}
			>
				<Icon symbol="close" size={20} />
			</button>
		</div>
		<div class="dialog-body">
			<div>
				<label class="field-label" for="d-file"
					>Berkas (PDF, JPEG, PNG, maks 10 MB) <span class="required-mark">*</span></label
				>
				<input
					class="field"
					id="d-file"
					name="file"
					type="file"
					accept="application/pdf,image/jpeg,image/png"
					required
					aria-required="true"
				/>
			</div>
			<div>
				<label class="field-label" for="d-cat">Kategori</label>
				<select class="field" id="d-cat" name="category">
					<option value="Kontrak">Kontrak</option>
					<option value="Invoice">Invoice</option>
					<option value="Bukti Bayar">Bukti Bayar</option>
					<option value="Inspirasi">Inspirasi</option>
					<option value="Lainnya">Lainnya</option>
				</select>
			</div>
		</div>
		<div class="dialog-footer">
			<button type="button" class="btn-outline" onclick={() => dialog?.close()}>Batal</button>
			<button type="submit" class="btn-primary">Unggah</button>
		</div>
	</form>
</dialog>
