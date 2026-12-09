<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { backdropClose } from '$lib/actions/backdrop-close';
	import { formatIdr, formatShortDate, toDateInputValue } from '$lib/format';

	let { data }: { data: any } = $props();

	let weddingDialog: HTMLDialogElement | undefined = $state();
	let inviteBannerVisible = $state(true);

	const s = $derived(data.summary ?? { plannedTotal: 0, committedTotal: 0, paidTotal: 0 });
	const remaining = $derived(Math.max(s.plannedTotal - s.paidTotal, 0));
	const spentShare = $derived(
		s.plannedTotal > 0 ? Math.round((s.paidTotal / s.plannedTotal) * 1000) / 10 : 0
	);
	const paidWidth = $derived(s.plannedTotal > 0 ? (s.paidTotal / s.plannedTotal) * 100 : 0);
	const commitWidth = $derived(
		s.plannedTotal > 0 ? (Math.max(s.committedTotal - s.paidTotal, 0) / s.plannedTotal) * 100 : 0
	);
	const couple = $derived(
		[data.wedding?.partnerOneName, data.wedding?.partnerTwoName].filter(Boolean).join(' & ') ||
			data.wedding?.title ||
			'Pernikahan Kita'
	);
	const dateLabel = $derived(
		data.wedding?.weddingDate
			? new Intl.DateTimeFormat('id-ID', {
					day: 'numeric',
					month: 'long',
					year: 'numeric',
					timeZone: 'UTC'
				}).format(new Date(data.wedding.weddingDate))
			: null
	);

	const topCategories = $derived(
		data.categories.filter((category: any) => category.planned > 0).slice(0, 5)
	);
	const statusPill: Record<string, string> = {
		todo: 'bg-surface-container text-on-surface-variant',
		in_progress: 'bg-warning-container text-on-warning-container',
		done: 'bg-success-container text-on-success-container',
		cancelled: 'bg-surface-container-high text-on-surface-variant'
	};
	const statusLabel: Record<string, string> = {
		todo: 'Belum',
		in_progress: 'Proses',
		done: 'Selesai',
		cancelled: 'Batal'
	};
	const relative = (value: Date | string) => {
		const then = new Date(value).getTime();
		const diff = Date.now() - then;
		const minutes = Math.round(diff / 60000);
		if (minutes < 1) return 'baru saja';
		if (minutes < 60) return `${minutes} menit lalu`;
		const hours = Math.round(minutes / 60);
		if (hours < 24) return `${hours} jam lalu`;
		const days = Math.round(hours / 24);
		if (days === 1) return 'kemarin';
		if (days < 7) return `${days} hari lalu`;
		return formatShortDate(new Date(value));
	};
</script>

<div class="flex flex-col gap-gutter-lg">
	<!-- Partner invitation prompt (dismissible, owner only) -->
	{#if data.role === 'owner' && (data.members?.length ?? 0) < 2 && inviteBannerVisible}
		<section
			class="surface-card px-gutter-md py-gutter-sm flex items-center gap-gutter-sm"
			role="status"
		>
			<Icon symbol="favorite" size={18} />
			<p class="font-body text-body-sm text-on-surface-variant flex-1 min-w-0">
				Belum berdua? Undang pasangan Anda untuk merencanakan bersama.
				<a href="/undang" class="text-primary underline underline-offset-2">Undang pasangan</a>
			</p>
			<button
				type="button"
				class="icon-btn"
				aria-label="Tutup pengingat undangan"
				onclick={() => (inviteBannerVisible = false)}
			>
				<Icon symbol="close" size={18} />
			</button>
		</section>
	{/if}

	<!-- Wedding editorial header -->
	<section class="surface-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
		<div
			class="lg:col-span-7 p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md"
		>
			<div class="flex flex-col gap-gutter-xs">
				<span class="font-label text-label-md text-primary uppercase tracking-wider">
					Pernikahan Kita
				</span>
				<h1
					class="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance"
				>
					{couple}
				</h1>
				<p class="font-body text-body-md text-on-surface-variant max-w-prose text-pretty">
					{dateLabel ? `${dateLabel} • ` : ''}{data.wedding?.location ?? 'Lokasi belum diisi'}.
					Semua anggaran, pembayaran, dan persiapan dikelola bersama dalam satu ruang kerja.
				</p>
			</div>
			<div class="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
				<div
					class="lg:hidden px-gutter-md py-gutter-sm rounded-md bg-surface-container flex items-center gap-gutter-sm"
				>
					<Icon symbol="calendar_month" size={20} />
					<div>
						<span class="font-label text-label-sm text-on-surface-variant block">Hitung Mundur</span
						>
						<span class="font-title text-title-md text-on-surface tabular-nums">
							{data.daysLeft === null
								? 'Tanggal belum diisi'
								: `${Math.max(data.daysLeft, 0)} Hari Menuju Akad`}
						</span>
					</div>
				</div>
				<button
					type="button"
					class="btn-outline"
					onclick={() => weddingDialog?.showModal()}
					aria-label="Ubah detail pernikahan"
				>
					<Icon symbol="edit" size={18} />
					<span>Ubah Tanggal</span>
				</button>
				<a href={data.budgetItemCount === 0 ? '/anggaran' : '/transaksi'} class="btn-primary">
					<Icon symbol="add" size={18} />
					<span>{data.budgetItemCount === 0 ? 'Tambah Item Anggaran' : 'Catat Pembayaran'}</span>
				</a>
			</div>
		</div>
		<div
			class="hidden lg:flex lg:col-span-5 min-h-[180px] bg-surface-container relative items-end p-gutter-lg"
		>
			<div
				class="absolute inset-0 opacity-[0.16]"
				style="background-image: radial-gradient(circle at 20% 30%, #34483d 0, transparent 45%), radial-gradient(circle at 75% 65%, #879581 0, transparent 40%);"
			></div>
			<p class="relative font-headline text-headline-sm text-primary max-w-xs">
				Rencana yang tenang, keputusan yang tercatat.
			</p>
		</div>
	</section>

	<!-- Financial summary -->
	<section
		aria-label="Ringkasan Keuangan"
		class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md"
	>
		<article class="surface-card p-gutter-lg flex flex-col justify-between gap-gutter-sm">
			<header class="flex items-center justify-between gap-gutter-sm">
				<h3 class="font-label text-label-md text-on-surface-variant">Total Anggaran</h3>
				<Icon symbol="account_balance_wallet" size={20} />
			</header>
			<div>
				<p class="font-headline text-headline-md text-on-surface tabular-nums">
					{formatIdr(s.plannedTotal)}
				</p>
				<p class="font-body text-body-sm text-on-surface-variant mt-gutter-xs">
					{data.categories.length} kategori rencana biaya
				</p>
			</div>
		</article>

		<article class="surface-card p-gutter-lg flex flex-col justify-between gap-gutter-sm">
			<header class="flex items-center justify-between gap-gutter-sm">
				<h3 class="font-label text-label-md text-on-surface-variant">Total Komitmen</h3>
				<Icon symbol="receipt" size={20} />
			</header>
			<div>
				<p class="font-headline text-headline-md text-on-surface tabular-nums">
					{formatIdr(s.committedTotal)}
				</p>
				<p class="font-body text-body-sm text-on-surface-variant mt-gutter-xs tabular-nums">
					{s.plannedTotal > 0
						? `${Math.round((s.committedTotal / s.plannedTotal) * 1000) / 10}% dari total anggaran`
						: 'Belum ada anggaran'}
				</p>
			</div>
		</article>

		<article class="surface-card p-gutter-lg flex flex-col justify-between gap-gutter-sm">
			<header class="flex items-center justify-between gap-gutter-sm">
				<h3 class="font-label text-label-md text-on-surface-variant">Total Dibayar</h3>
				<Icon symbol="check_circle" size={20} />
			</header>
			<div>
				<p class="font-headline text-headline-md text-on-surface tabular-nums">
					{formatIdr(s.paidTotal)}
				</p>
				<p class="font-body text-body-sm text-on-surface-variant mt-gutter-xs tabular-nums">
					Sisa tagihan {formatIdr(Math.max(s.committedTotal - s.paidTotal, 0))}
				</p>
			</div>
		</article>

		<article class="surface-card p-gutter-lg flex flex-col justify-between gap-gutter-sm">
			<header class="flex items-center justify-between gap-gutter-sm">
				<h3 class="font-label text-label-md text-on-surface-variant">Dana Siap</h3>
				<Icon symbol="savings" size={20} />
			</header>
			<div>
				<p class="font-headline text-headline-md text-primary tabular-nums whitespace-nowrap">
					{formatIdr(data.totalSourceBalance ?? 0)}
				</p>
				<p class="font-body text-body-sm text-on-surface-variant mt-gutter-xs tabular-nums">
					Saldo sumber dana • Sisa rencana <span class="whitespace-nowrap"
						>{formatIdr(remaining)}</span
					>
				</p>
			</div>
		</article>
	</section>

	<section class="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
		<!-- Budget progress -->
		<div class="lg:col-span-7 surface-card p-gutter-lg flex flex-col gap-gutter-md">
			<div class="flex items-center justify-between gap-gutter-sm">
				<div>
					<h3 class="font-headline text-headline-sm text-on-surface">
						Progres Anggaran per Kategori
					</h3>
					<p class="font-body text-body-sm text-on-surface-variant">
						Perbandingan rencana dan realisasi pengeluaran utama
					</p>
				</div>
				<a
					href="/anggaran"
					class="inline-flex items-center min-h-11 font-label text-label-md text-primary hover:underline"
					>Lihat Semua</a
				>
			</div>

			<div class="bg-surface-container-low rounded-md p-gutter-md flex flex-col gap-gutter-sm">
				<div class="flex items-center justify-between gap-gutter-sm">
					<span class="font-title text-title-sm text-on-surface">Realisasi Keseluruhan</span>
					<span class="font-title text-title-sm text-primary tabular-nums whitespace-nowrap">
						{formatIdr(s.paidTotal)} / {formatIdr(s.plannedTotal)} ({spentShare}%)
					</span>
				</div>
				<div class="w-full h-3 rounded-full bg-surface-container-high overflow-hidden flex">
					<div class="bg-primary h-full" style={`width:${Math.min(paidWidth, 100)}%`}></div>
					<div
						class="bg-tertiary h-full"
						style={`width:${Math.min(commitWidth, 100 - paidWidth)}%`}
					></div>
				</div>
				<div class="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
					<span
						class="inline-flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant"
					>
						<span class="w-2.5 h-2.5 rounded-full bg-primary"></span>Sudah Dibayar ({formatIdr(
							s.paidTotal
						)})
					</span>
					<span
						class="inline-flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant"
					>
						<span class="w-2.5 h-2.5 rounded-full bg-tertiary"></span>Tagihan Berjalan ({formatIdr(
							Math.max(s.committedTotal - s.paidTotal, 0)
						)})
					</span>
					<span
						class="inline-flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant"
					>
						<span class="w-2.5 h-2.5 rounded-full bg-surface-container-high"></span>Sisa Rencana ({formatIdr(
							remaining
						)})
					</span>
				</div>
			</div>

			<div class="flex flex-col gap-gutter-md">
				{#each topCategories as category (category.categoryId)}
					<div class="flex flex-col gap-1.5">
						<div class="flex items-center justify-between">
							<span class="font-body text-body-md text-on-surface">{category.name}</span>
							<span class="font-body text-body-sm text-on-surface-variant tabular-nums">
								{formatIdr(category.paid)} / {formatIdr(category.planned)}
							</span>
						</div>
						<div class="w-full h-2 rounded-full bg-surface-container overflow-hidden">
							<div
								class="bg-primary h-full rounded-full"
								style={`width:${category.planned > 0 ? Math.min((category.paid / category.planned) * 100, 100) : 0}%`}
							></div>
						</div>
					</div>
				{:else}
					<EmptyState
						icon="account_balance_wallet"
						title="Belum ada item anggaran"
						message="Mulai dari item pertama agar progres dan realisasi bisa dipantau."
						actionLabel="Tambah Item Anggaran"
						actionHref="/anggaran"
					/>
				{/each}
			</div>
		</div>

		<div class="lg:col-span-5 flex flex-col gap-gutter-lg">
			<!-- Upcoming tasks -->
			<div class="surface-card p-gutter-lg flex flex-col gap-gutter-md">
				<div class="flex items-center justify-between">
					<h3 class="font-headline text-headline-sm text-on-surface">Tugas Terdekat</h3>
					<a
						href="/tugas"
						class="inline-flex items-center min-h-11 font-label text-label-md text-primary hover:underline"
						>Kelola Tugas</a
					>
				</div>
				<ul class="divide-y divide-outline-variant">
					{#each data.tasks as task (task.id)}
						<li class="py-gutter-sm flex items-start justify-between gap-gutter-sm">
							<div class="flex items-start gap-gutter-sm">
								<Icon
									symbol={task.status === 'done' ? 'check_box' : 'check_box_outline_blank'}
									size={18}
								/>
								<div>
									<span
										class="font-body text-body-md block"
										class:text-on-surface={task.status !== 'done'}
										class:text-on-surface-variant={task.status === 'done'}
									>
										{task.title}
									</span>
									<span class="font-body text-body-sm text-on-surface-variant">
										{task.categoryName} • {task.dueDate
											? `Jatuh tempo ${formatShortDate(new Date(task.dueDate))}`
											: 'Tanpa tenggat'}
									</span>
								</div>
							</div>
							<span class={`pill shrink-0 ${statusPill[task.status] ?? statusPill.todo}`}>
								{statusLabel[task.status] ?? task.status}
							</span>
						</li>
					{:else}
						<li class="py-gutter-sm font-body text-body-md text-on-surface-variant">
							Tidak ada tugas terbuka.
						</li>
					{/each}
				</ul>
			</div>

			<!-- Recent activity -->
			<div class="surface-card p-gutter-lg flex flex-col gap-gutter-md">
				<h3 class="font-headline text-headline-sm text-on-surface">Aktivitas Terbaru</h3>
				<ul class="flex flex-col gap-gutter-md">
					{#each data.activity as row (row.id)}
						<li class="flex items-start gap-gutter-sm">
							<span
								class="w-7 h-7 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-label text-label-sm shrink-0 mt-0.5"
							>
								{(row.actorName ?? 'S')[0]}
							</span>
							<div>
								<p class="font-body text-body-md text-on-surface">
									<span class="font-title font-semibold">{row.actorName ?? 'Seseorang'}</span>
									{row.summary}
								</p>
								<span class="font-body text-body-sm text-on-surface-variant"
									>{relative(row.createdAt)}</span
								>
							</div>
						</li>
					{:else}
						<li class="font-body text-body-md text-on-surface-variant">
							Belum ada aktivitas tercatat.
						</li>
					{/each}
				</ul>
			</div>
		</div>
	</section>
</div>

<dialog
	bind:this={weddingDialog}
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="wedding-dialog-title"
>
	<form
		method="POST"
		action="?/updateWedding"
		use:enhance={() =>
			async ({ update }) => {
				await update();
				weddingDialog?.close();
			}}
	>
		<div class="dialog-header">
			<h3 id="wedding-dialog-title" class="font-headline text-headline-sm text-on-surface">
				Ubah detail pernikahan
			</h3>
			<button
				type="button"
				class="icon-btn dialog-close"
				aria-label="Tutup"
				onclick={() => weddingDialog?.close()}
			>
				<Icon symbol="close" size={20} />
			</button>
		</div>
		<div class="dialog-body">
			<div>
				<label class="field-label" for="wed-title">Judul pernikahan</label>
				<input
					class="field"
					id="wed-title"
					name="title"
					maxlength={120}
					value={data.wedding?.title ?? ''}
				/>
			</div>
			<div>
				<label class="field-label" for="wed-date">Tanggal akad</label>
				<input
					class="field"
					id="wed-date"
					name="weddingDate"
					type="date"
					value={data.wedding?.weddingDate
						? toDateInputValue(new Date(data.wedding.weddingDate))
						: ''}
				/>
			</div>
			<div>
				<label class="field-label" for="wed-location">Lokasi</label>
				<input
					class="field"
					id="wed-location"
					name="location"
					maxlength={200}
					value={data.wedding?.location ?? ''}
				/>
			</div>
		</div>
		<div class="dialog-footer">
			<button type="button" class="btn-outline" onclick={() => weddingDialog?.close()}>Batal</button
			>
			<button type="submit" class="btn-primary">Simpan perubahan</button>
		</div>
	</form>
</dialog>
