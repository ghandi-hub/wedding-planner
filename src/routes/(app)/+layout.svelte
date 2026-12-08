<script lang="ts">
	import { page } from '$app/state';
	import Icon from '$lib/components/Icon.svelte';

	let { data, children } = $props();

	const baseNav = [
		{ href: '/ringkasan', label: 'Ringkasan', icon: 'dashboard' },
		{ href: '/anggaran', label: 'Anggaran', icon: 'account_balance_wallet' },
		{ href: '/transaksi', label: 'Transaksi', icon: 'receipt_long' },
		{ href: '/vendor', label: 'Vendor', icon: 'storefront' },
		{ href: '/tugas', label: 'Daftar Tugas', icon: 'checklist' },
		{ href: '/dokumen', label: 'Dokumen', icon: 'folder_open' }
	];

	// Only the owner manages membership; the member account never sees the invite screen.
	const nav = $derived(
		data.role === 'owner'
			? [...baseNav, { href: '/undang', label: 'Anggota', icon: 'group' }]
			: baseNav
	);

	const titles: Record<string, string> = {
		'/ringkasan': 'Ringkasan',
		'/anggaran': 'Anggaran Pernikahan',
		'/transaksi': 'Riwayat Transaksi & Pembayaran',
		'/vendor': 'Vendor & Perbandingan Harga',
		'/tugas': 'Daftar Tugas Persiapan',
		'/dokumen': 'Arsip Dokumen Pernikahan',
		'/undang': 'Anggota Ruang Kerja'
	};

	const current = $derived(page.url.pathname.replace(/\/$/, '') || '/ringkasan');
	const title = $derived(titles[current] ?? 'EverAfter');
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
</script>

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

		<div
			class="pt-gutter-md border-t border-outline-variant flex items-center justify-between gap-gutter-sm"
		>
			<div class="flex items-center gap-gutter-sm min-w-0">
				<span class="w-2 h-2 rounded-full bg-success shrink-0"></span>
				<span class="font-body text-body-sm text-on-surface-variant truncate">
					{data.role === 'owner' ? 'Pemilik ruang kerja' : 'Anggota ruang kerja'}
				</span>
			</div>
			<form method="POST" action="/logout">
				<button
					type="submit"
					class="font-label text-label-sm text-on-surface-variant hover:text-on-surface underline underline-offset-2"
				>
					Keluar
				</button>
			</form>
		</div>
	</aside>

	<!-- Content column -->
	<div class="flex-1 min-w-0 flex flex-col">
		<header
			class="sticky top-0 z-20 bg-surface border-b border-outline-variant px-gutter-md lg:px-gutter-xl py-gutter-md flex items-center justify-between gap-gutter-md"
		>
			<div class="flex items-center gap-gutter-sm">
				<div
					class="lg:hidden w-8 h-8 rounded-md bg-primary text-on-primary flex items-center justify-center"
				>
					<Icon symbol="spa" size={18} />
				</div>
				<h1 class="font-headline text-headline-sm lg:text-headline-md text-on-surface">{title}</h1>
			</div>
			<div class="flex items-center gap-gutter-sm lg:gap-gutter-md">
				{#if data.daysLeft !== null}
					<span
						class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-tertiary-container text-on-tertiary-container font-label text-label-sm tabular-nums"
					>
						{Math.max(data.daysLeft, 0)} hari menuju akad
					</span>
				{/if}
				<div class="flex items-center gap-gutter-sm pl-gutter-sm border-l border-outline-variant">
					<span
						class="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-label text-label-sm"
						aria-hidden="true">{initials(data.user?.displayName)}</span
					>
					<span class="hidden sm:inline font-label text-label-lg text-on-surface"
						>{data.user?.displayName ?? ''}</span
					>
				</div>
			</div>
		</header>

		<main
			class="flex-1 px-gutter-md lg:px-gutter-xl py-gutter-lg pb-24 lg:pb-gutter-lg max-w-[1200px] w-full mx-auto"
		>
			{@render children()}
		</main>
	</div>
</div>

<!-- Bottom navigation (mobile) -->
<nav
	aria-label="Navigasi Utama"
	class="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface-container-lowest border-t border-outline-variant grid"
	style={`grid-template-columns: repeat(${nav.length}, minmax(0, 1fr))`}
>
	{#each nav as item (item.href)}
		<a
			href={item.href}
			class="flex flex-col items-center gap-1 py-gutter-sm font-label text-label-sm"
			class:text-primary={current === item.href}
			class:text-on-surface-variant={current !== item.href}
			aria-current={current === item.href ? 'page' : undefined}
		>
			<Icon symbol={item.icon} size={20} />
			<span class="text-[10px] leading-tight">{item.label.split(' ')[0]}</span>
		</a>
	{/each}
</nav>
