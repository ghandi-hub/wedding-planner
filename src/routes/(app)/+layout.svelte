<script lang="ts">
	import { page } from '$app/state';
	import Icon from '$lib/components/Icon.svelte';
	import { backdropClose } from '$lib/actions/backdrop-close';

	let { data, children } = $props();

	const baseNav = [
		{ href: '/ringkasan', label: 'Ringkasan', icon: 'dashboard' },
		{ href: '/anggaran', label: 'Anggaran', icon: 'account_balance_wallet' },
		{ href: '/transaksi', label: 'Transaksi', icon: 'receipt_long' },
		{ href: '/vendor', label: 'Vendor', icon: 'storefront' },
		{ href: '/tugas', label: 'Tugas', icon: 'checklist' },
		{ href: '/dokumen', label: 'Dokumen', icon: 'folder_open' }
	];

	// Only the owner manages membership; the member account never sees the invite screen.
	const nav = $derived(
		data.role === 'owner'
			? [...baseNav, { href: '/undang', label: 'Anggota', icon: 'group' }]
			: baseNav
	);

	// Five destinations max on the bottom bar; the rest live in the "Lainnya" sheet.
	const primaryNav = $derived(
		nav.filter((item) => ['/ringkasan', '/anggaran', '/transaksi', '/tugas'].includes(item.href))
	);
	const secondaryNav = $derived(
		[
			...nav.filter((item) => item.href === '/vendor' || item.href === '/dokumen'),
			{ href: '/undang', label: 'Anggota', icon: 'group' }
		].filter((item) => item.href !== '/undang' || data.role === 'owner')
	);

	// Short shell labels; the in-page heading carries the descriptive title.
	const titles: Record<string, string> = {
		'/ringkasan': 'Ringkasan',
		'/anggaran': 'Anggaran',
		'/transaksi': 'Transaksi',
		'/vendor': 'Vendor',
		'/tugas': 'Tugas',
		'/dokumen': 'Dokumen',
		'/undang': 'Anggota'
	};

	const current = $derived(page.url.pathname.replace(/\/$/, '') || '/ringkasan');
	const title = $derived(titles[current] ?? 'EverAfter');
	const roleLabel = $derived(data.role === 'owner' ? 'Pemilik ruang kerja' : 'Anggota ruang kerja');
	const initials = (name: string | null | undefined) =>
		(name ?? '?')
			.trim()
			.split(/\s+/)
			.slice(0, 2)
			.map((word) => word[0]?.toUpperCase() ?? '')
			.join('');
	const couple = $derived(
		[data.wedding?.partnerOneName, data.wedding?.partnerTwoName].filter(Boolean).join(' & ') ||
			data.wedding?.title ||
			'tanpa nama'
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

	let accountOpen = $state(false);
	let accountWrap: HTMLDivElement | undefined = $state();
	let moreSheet: HTMLDialogElement | undefined = $state();
	let sheetOpen = $state(false);

	function closeAccount() {
		accountOpen = false;
	}

	function handlePointerDown(event: PointerEvent) {
		if (!accountOpen) return;
		if (accountWrap && !accountWrap.contains(event.target as Node)) closeAccount();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		if (accountOpen) closeAccount();
	}
</script>

<svelte:window onpointerdown={handlePointerDown} onkeydown={handleKeydown} />

<svelte:head><title>{title} — EverAfter</title></svelte:head>

<div class="min-h-screen bg-surface flex">
	<!-- Persistent sidebar (desktop) -->
	<aside
		class="hidden lg:flex w-64 shrink-0 bg-surface-container-low border-r border-outline-variant min-h-screen flex-col justify-between p-gutter-lg"
	>
		<div class="flex flex-col gap-gutter-lg">
			<a href="/ringkasan" class="flex items-center gap-gutter-sm">
				<div class="w-9 h-9 rounded-md bg-primary text-on-primary flex items-center justify-center">
					<Icon symbol="spa" size={20} />
				</div>
				<div>
					<span class="font-headline text-headline-sm text-on-surface block leading-none"
						>EverAfter</span
					>
					<span class="font-label text-label-sm text-on-surface-variant">
						Perencana Pernikahan
					</span>
				</div>
			</a>

			<div
				class="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
			>
				<div class="flex items-center justify-between">
					<div class="flex -space-x-2">
						{#each data.members.slice(0, 2) as member (member.id)}
							<span
								class="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-label text-label-sm border-2 border-surface-container-lowest"
								title={member.displayName}>{initials(member.displayName)}</span
							>
						{/each}
					</div>
					{#if data.daysLeft !== null}
						<span
							class="inline-flex items-center px-2 py-0.5 rounded-full bg-tertiary-container text-on-tertiary-container font-label text-label-sm tabular-nums"
						>
							{Math.max(data.daysLeft, 0)} Hari Lagi
						</span>
					{/if}
				</div>
				<div>
					<p class="font-title text-title-sm text-on-surface">{couple}</p>
					<p class="font-body text-body-sm text-on-surface-variant">
						{dateLabel ?? 'Tanggal belum diisi'}
					</p>
				</div>
			</div>

			<nav aria-label="Navigasi Utama" class="flex flex-col gap-gutter-xs">
				{#each nav as item (item.href)}
					<a
						href={item.href}
						class="nav-link"
						aria-current={current === item.href ? 'page' : undefined}
					>
						<Icon symbol={item.icon} size={20} />
						<span>{item.label}</span>
					</a>
				{/each}
			</nav>
		</div>

		<div class="pt-gutter-md border-t border-outline-variant flex items-center gap-gutter-sm">
			<span class="w-2 h-2 rounded-full bg-success shrink-0"></span>
			<span class="font-body text-body-sm text-on-surface-variant truncate">{roleLabel}</span>
		</div>
	</aside>

	<!-- Content column -->
	<div class="flex-1 min-w-0 flex flex-col">
		<header
			class="sticky top-0 z-20 bg-surface border-b border-outline-variant px-gutter-md lg:px-gutter-xl py-gutter-sm lg:py-gutter-md flex items-center justify-between gap-gutter-md"
		>
			<div class="flex items-center gap-gutter-sm min-w-0">
				<div
					class="lg:hidden w-8 h-8 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0"
				>
					<Icon symbol="spa" size={18} />
				</div>
				<p
					class="font-title text-title-md lg:font-headline lg:text-headline-sm text-on-surface truncate"
					aria-hidden="true"
				>
					{title}
				</p>
			</div>
			<div class="flex items-center gap-gutter-sm lg:gap-gutter-md shrink-0">
				{#if data.daysLeft !== null && current !== '/ringkasan'}
					<span
						class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-tertiary-container text-on-tertiary-container font-label text-label-sm tabular-nums"
					>
						{Math.max(data.daysLeft, 0)} hari menuju akad
					</span>
				{/if}
				<div class="relative" bind:this={accountWrap}>
					<button
						type="button"
						class="flex items-center gap-gutter-sm rounded-full py-1 pl-1 pr-2 hover:bg-surface-container transition-colors min-w-11 min-h-11"
						aria-haspopup="menu"
						aria-expanded={accountOpen}
						aria-controls="account-menu"
						aria-label="Menu akun"
						onclick={() => (accountOpen = !accountOpen)}
					>
						<span
							class="w-9 h-9 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-label text-label-lg"
							aria-hidden="true">{initials(data.user?.displayName)}</span
						>
						<span class="hidden sm:inline font-label text-label-lg text-on-surface"
							>{data.user?.displayName ?? ''}</span
						>
						<Icon symbol="expand_more" size={18} />
					</button>

					{#if accountOpen}
						<div
							id="account-menu"
							role="menu"
							aria-label="Menu akun"
							class="absolute right-0 top-full mt-2 w-64 surface-card p-gutter-sm flex flex-col gap-gutter-xs z-50"
						>
							<div class="px-gutter-sm py-gutter-xs border-b border-outline-variant pb-gutter-sm">
								<p class="font-title text-title-sm text-on-surface truncate">
									{data.user?.displayName ?? 'Tanpa nama'}
								</p>
								<p class="font-body text-body-sm text-on-surface-variant truncate">{roleLabel}</p>
							</div>
							{#if data.role === 'owner'}
								<a
									href="/undang"
									role="menuitem"
									class="menu-item flex items-center gap-gutter-sm min-h-11"
									onclick={closeAccount}
								>
									<Icon symbol="group" size={18} /><span>Anggota</span>
								</a>
							{/if}
							<form method="POST" action="/logout">
								<button
									type="submit"
									role="menuitem"
									class="menu-item flex items-center gap-gutter-sm min-h-11 text-error hover:bg-error-container/40"
								>
									<Icon symbol="logout" size={18} /><span>Keluar</span>
								</button>
							</form>
						</div>
					{/if}
				</div>
			</div>
		</header>

		<main
			class="flex-1 px-gutter-md lg:px-gutter-xl py-gutter-lg pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-gutter-lg max-w-[1200px] w-full mx-auto"
		>
			{@render children()}
		</main>
	</div>
</div>

<!-- Bottom navigation (mobile): 5 destinations, secondary links in a sheet -->
<nav
	aria-label="Navigasi Utama"
	class="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container-lowest border-t border-outline-variant grid grid-cols-5"
	style="padding-bottom: env(safe-area-inset-bottom)"
>
	{#each primaryNav as item (item.href)}
		<a
			href={item.href}
			class="mobile-nav-link flex flex-col items-center justify-center gap-1 py-gutter-sm min-h-14 font-label text-label-sm transition-colors"
			class:font-semibold={current === item.href}
			aria-current={current === item.href ? 'page' : undefined}
		>
			<Icon symbol={item.icon} size={20} />
			<span class="text-[11px] leading-tight">{item.label}</span>
		</a>
	{/each}
	<button
		type="button"
		class="mobile-nav-link flex flex-col items-center justify-center gap-1 py-gutter-sm min-h-14 font-label text-label-sm transition-colors"
		aria-haspopup="dialog"
		aria-expanded={sheetOpen}
		onclick={() => {
			sheetOpen = true;
			moreSheet?.showModal();
		}}
	>
		<Icon symbol="more_vert" size={20} />
		<span class="text-[11px] leading-tight">Lainnya</span>
	</button>
</nav>

<dialog
	bind:this={moreSheet}
	class="dialog sheet"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="more-sheet-title"
	onclose={() => (sheetOpen = false)}
>
	<div class="dialog-header">
		<h2 id="more-sheet-title" class="font-headline text-headline-sm text-on-surface">Lainnya</h2>
		<button
			type="button"
			class="icon-btn dialog-close"
			aria-label="Tutup"
			onclick={() => moreSheet?.close()}
		>
			<Icon symbol="close" size={20} />
		</button>
	</div>
	<div class="dialog-body sheet-body gap-gutter-xs">
		{#each secondaryNav as item (item.href)}
			<a
				href={item.href}
				class="nav-link min-h-11"
				aria-current={current === item.href ? 'page' : undefined}
				onclick={() => moreSheet?.close()}
			>
				<Icon symbol={item.icon} size={20} />
				<span>{item.label}</span>
			</a>
		{/each}
		<form method="POST" action="/logout" class="pt-gutter-xs border-t border-outline-variant">
			<button
				type="submit"
				class="nav-link w-full min-h-11 text-error"
				style="color: var(--color-error)"
			>
				<Icon symbol="logout" size={20} />
				<span>Keluar</span>
			</button>
		</form>
	</div>
</dialog>
