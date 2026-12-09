<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import { backdropClose } from '$lib/actions/backdrop-close';
	import { formatShortDate, shortUrlLabel, toDateInputValue, urlOrNull } from '$lib/format';

	let { data, form }: { data: any; form: any } = $props();

	const categories = $derived(data.categories ?? []);
	const total = $derived(categories.reduce((sum: number, c: any) => sum + c.tasks.length, 0));
	const done = $derived(
		categories.reduce(
			(sum: number, c: any) => sum + c.tasks.filter((t: any) => t.status === 'done').length,
			0
		)
	);
	const progress = $derived(total > 0 ? Math.round((done / total) * 100) : 0);
	const doneCount = (category: any) =>
		category.tasks.filter((task: any) => task.status === 'done').length;
	const priorityLabel: Record<string, string> = { low: 'Rendah', medium: 'Sedang', high: 'Tinggi' };
	const statusLabel: Record<string, string> = {
		todo: 'Belum',
		in_progress: 'Dikerjakan',
		done: 'Selesai',
		cancelled: 'Dibatalkan'
	};
	const statusClass: Record<string, string> = {
		todo: 'bg-surface-container text-on-surface-variant',
		in_progress: 'bg-warning-container text-on-warning-container',
		done: 'bg-success-container text-on-success-container',
		cancelled: 'bg-error-container text-on-error-container'
	};

	// Filters run on data already loaded for the page: no extra endpoint needed.
	let statusFilter = $state('all');
	let assigneeFilter = $state('all');
	let categoryFilter = $state('all');
	let search = $state('');
	const currentUserId = $derived(data.user?.id ?? '');
	const memberIds = $derived(new Set((data.members ?? []).map((m: any) => m.id)));

	const matchesFilters = (task: any) => {
		if (statusFilter === 'open' && task.status === 'done') return false;
		if (statusFilter === 'done' && task.status !== 'done') return false;
		if (statusFilter === 'cancelled' && task.status !== 'cancelled') return false;
		if (assigneeFilter === 'both' && task.assigneeType !== 'both') return false;
		if (
			assigneeFilter === 'mine' &&
			!(task.assigneeType === 'user' && task.assigneeUserId === currentUserId)
		)
			return false;
		if (
			assigneeFilter === 'partner' &&
			!(
				task.assigneeType === 'user' &&
				task.assigneeUserId !== currentUserId &&
				memberIds.has(task.assigneeUserId)
			)
		)
			return false;
		const needle = search.trim().toLowerCase();
		if (needle && !`${task.title} ${task.description ?? ''}`.toLowerCase().includes(needle))
			return false;
		return true;
	};

	const filteredCategories = $derived(
		categories
			.filter((category: any) => categoryFilter === 'all' || category.id === categoryFilter)
			.map((category: any) => ({
				...category,
				tasks: category.tasks.filter(matchesFilters)
			}))
			.filter((category: any) => category.tasks.length > 0)
	);
	const filtersActive = $derived(
		statusFilter !== 'all' ||
			assigneeFilter !== 'all' ||
			categoryFilter !== 'all' ||
			search.trim() !== ''
	);

	let taskDialog: HTMLDialogElement | undefined = $state();
	let categoryDialog: HTMLDialogElement | undefined = $state();
	let activeCategory = $state('');
	let editingId = $state('');
	let taskTitle = $state('');
	let taskDueDate = $state('');
	let taskPriority = $state('medium');
	let taskAssignee = $state('');
	let taskDescription = $state('');

	// One dialog serves both create and edit; the form action switches on editingId.
	const openTask = (id: string) => {
		editingId = '';
		taskTitle = '';
		taskDueDate = '';
		taskPriority = 'medium';
		taskAssignee = '';
		taskDescription = '';
		activeCategory = id;
		taskDialog?.showModal();
	};
	const editTask = (task: any) => {
		editingId = task.id;
		taskTitle = task.title;
		activeCategory = task.categoryId;
		taskDueDate = task.dueDate ? toDateInputValue(task.dueDate) : '';
		taskPriority = task.priority;
		taskAssignee = task.assigneeUserId ?? '';
		taskDescription = task.description ?? '';
		taskDialog?.showModal();
	};
</script>

<div class="flex flex-col gap-gutter-lg">
	<div class="flex flex-wrap items-end justify-between gap-gutter-md">
		<div>
			<h1 class="font-headline text-headline-md text-on-surface">Daftar Tugas</h1>
			<p class="font-body text-body-md text-on-surface-variant mt-gutter-xs tabular-nums">
				{done} dari {total} tugas selesai ({progress}%)
			</p>
		</div>
		<div class="flex flex-wrap gap-gutter-sm">
			<button type="button" class="btn-outline" onclick={() => categoryDialog?.showModal()}>
				<Icon symbol="create_new_folder" size={18} /><span>Kategori</span>
			</button>
			<button type="button" class="btn-primary" onclick={() => openTask(categories[0]?.id ?? '')}>
				<Icon symbol="add" size={18} /><span>Tugas Baru</span>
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

	<div class="surface-card p-gutter-md flex items-center gap-gutter-md">
		<div class="w-full h-2 rounded-full bg-surface-container-high overflow-hidden">
			<div class="bg-primary h-full transition-all" style={`width:${progress}%`}></div>
		</div>
		<span class="font-label text-label-md text-on-surface-variant shrink-0 tabular-nums"
			>{progress}%</span
		>
	</div>

	{#if total > 0}
		<section
			aria-label="Filter tugas"
			class="surface-card p-gutter-md grid grid-cols-2 items-end gap-gutter-sm md:flex md:flex-wrap"
		>
			<div class="col-span-2 md:w-40">
				<label class="field-label" for="task-category-filter">Kategori</label>
				<select class="field" id="task-category-filter" bind:value={categoryFilter}>
					<option value="all">Semua</option>
					{#each categories as category (category.id)}
						<option value={category.id}>{category.name}</option>
					{/each}
				</select>
			</div>
			<div class="md:w-40">
				<label class="field-label" for="task-status-filter">Status</label>
				<select class="field" id="task-status-filter" bind:value={statusFilter}>
					<option value="all">Semua</option>
					<option value="open">Belum selesai</option>
					<option value="done">Selesai</option>
					<option value="cancelled">Dibatalkan</option>
				</select>
			</div>
			<div class="md:w-40">
				<label class="field-label" for="task-assignee-filter">Dikerjakan</label>
				<select class="field" id="task-assignee-filter" bind:value={assigneeFilter}>
					<option value="all">Semua</option>
					<option value="mine">Tugas saya</option>
					<option value="partner">Pasangan</option>
					<option value="both">Berdua</option>
				</select>
			</div>
			<div class="col-span-2 md:flex-1 md:min-w-40">
				<label class="field-label" for="task-search">Cari tugas</label>
				<input
					class="field"
					id="task-search"
					type="search"
					placeholder="Cari judul atau catatan..."
					bind:value={search}
				/>
			</div>
			{#if filtersActive}
				<button
					type="button"
					class="btn-outline"
					onclick={() => {
						statusFilter = 'all';
						assigneeFilter = 'all';
						categoryFilter = 'all';
						search = '';
					}}
				>
					Reset filter
				</button>
			{/if}
		</section>
	{/if}

	<section class="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg items-start">
		{#each filteredCategories as category (category.id)}
			<article class="surface-card overflow-hidden">
				<header
					class="flex items-center justify-between gap-gutter-sm px-gutter-lg py-gutter-md border-b border-outline-variant"
				>
					<div>
						<h2 class="font-title text-title-md text-on-surface">{category.name}</h2>
						<p class="font-body text-body-sm text-on-surface-variant tabular-nums">
							{doneCount(category)}/{category.tasks.length} selesai
						</p>
					</div>
					<button
						type="button"
						class="icon-btn"
						aria-label={`Tambah tugas di ${category.name}`}
						onclick={() => openTask(category.id)}
					>
						<Icon symbol="add" size={20} />
					</button>
				</header>
				<ul class="divide-y divide-outline-variant">
					{#each category.tasks as task (task.id)}
						<li
							class="px-gutter-md py-gutter-sm flex items-start gap-gutter-sm hover:bg-surface-container-low transition-colors"
						>
							<form method="POST" action="?/toggle" use:enhance class="pt-0.5">
								<input type="hidden" name="id" value={task.id} />
								<button
									type="submit"
									class="icon-btn"
									aria-label={task.status === 'done' ? 'Tandai belum selesai' : 'Tandai selesai'}
								>
									<Icon
										symbol={task.status === 'done' ? 'check_circle' : 'radio_button_unchecked'}
										size={20}
									/>
								</button>
							</form>
							<div class="min-w-0 flex-1">
								<p
									class="font-body text-body-md text-on-surface"
									class:line-through={task.status === 'done'}
								>
									{task.title}
								</p>
								<p class="font-body text-body-sm text-on-surface-variant">
									{priorityLabel[task.priority]} • {task.dueDate
										? formatShortDate(new Date(task.dueDate))
										: 'Tanpa tenggat'}
									{task.assigneeName ? ` • ${task.assigneeName}` : ' • Berdua'}
								</p>
								{#if task.description}
									{@const href = urlOrNull(task.description)}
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
											{task.description}
										</p>
									{/if}
								{/if}
							</div>
							<span class={`pill shrink-0 ${statusClass[task.status] ?? statusClass.todo}`}
								>{statusLabel[task.status]}</span
							>
							<button
								type="button"
								class="icon-btn"
								aria-label={`Ubah tugas ${task.title}`}
								onclick={() => editTask(task)}
							>
								<Icon symbol="edit" size={18} />
							</button>
							<form method="POST" action="?/remove" use:enhance>
								<input type="hidden" name="id" value={task.id} />
								<button
									type="submit"
									class="icon-btn icon-btn-danger"
									aria-label={`Hapus tugas ${task.title}`}
								>
									<Icon symbol="delete" size={18} />
								</button>
							</form>
						</li>
					{/each}
				</ul>
			</article>
		{:else}
			<div class="surface-card xl:col-span-2">
				{#if categories.length === 0}
					<EmptyState
						icon="checklist"
						title="Belum ada kategori checklist"
						message="Buat kategori pertama untuk mulai menyusun tugas persiapan pernikahan."
						actionLabel="Kategori Baru"
						onaction={() => categoryDialog?.showModal()}
					/>
				{:else if total === 0}
					<EmptyState
						icon="checklist"
						title="Belum ada tugas"
						message="Mulai dari tugas pertama, misalnya menyiapkan dokumen KUA atau fitting busana."
						actionLabel="Tugas Baru"
						onaction={() => openTask(categories[0]?.id ?? '')}
					/>
				{:else}
					<EmptyState
						icon="search_off"
						title="Tidak ada tugas pada filter ini"
						message="Ubah kata kunci atau reset filter untuk melihat semua tugas."
						actionLabel="Reset filter"
						onaction={() => {
							statusFilter = 'all';
							assigneeFilter = 'all';
							categoryFilter = 'all';
							search = '';
						}}
					/>
				{/if}
			</div>
		{/each}
	</section>
</div>

<dialog
	bind:this={categoryDialog}
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="task-category-dialog-title"
>
	<form method="POST" action="?/addCategory" use:enhance>
		<div class="dialog-header">
			<h3 id="task-category-dialog-title" class="font-headline text-headline-sm text-on-surface">
				Kategori checklist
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
				<label class="field-label" for="c-name"
					>Nama kategori <span class="required-mark">*</span></label
				>
				<input
					class="field"
					id="c-name"
					name="name"
					required
					aria-required="true"
					maxlength={80}
					placeholder="Persiapan Akad"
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
	bind:this={taskDialog}
	class="dialog"
	use:backdropClose
	aria-modal="true"
	aria-labelledby="task-dialog-title"
>
	<form method="POST" action={editingId ? '?/updateTask' : '?/addTask'} use:enhance>
		{#if editingId}<input type="hidden" name="id" value={editingId} />{/if}
		<div class="dialog-header">
			<h3 id="task-dialog-title" class="font-headline text-headline-sm text-on-surface">
				{editingId ? 'Ubah tugas' : 'Tugas baru'}
			</h3>
			<button
				type="button"
				class="icon-btn dialog-close"
				aria-label="Tutup"
				onclick={() => taskDialog?.close()}
			>
				<Icon symbol="close" size={20} />
			</button>
		</div>
		<div class="dialog-body">
			<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
				<div class="sm:col-span-2">
					<label class="field-label" for="t-title"
						>Judul tugas <span class="required-mark">*</span></label
					>
					<input
						class="field"
						id="t-title"
						name="title"
						required
						aria-required="true"
						maxlength={160}
						bind:value={taskTitle}
					/>
				</div>
				<div>
					<label class="field-label" for="t-cat"
						>Kategori <span class="required-mark">*</span></label
					>
					<select
						class="field"
						id="t-cat"
						name="categoryId"
						required
						aria-required="true"
						bind:value={activeCategory}
					>
						{#each categories as category (category.id)}
							<option value={category.id}>{category.name}</option>
						{/each}
					</select>
				</div>
				<div>
					<label class="field-label" for="t-due">Tenggat</label>
					<input class="field" id="t-due" name="dueDate" type="date" bind:value={taskDueDate} />
				</div>
				<div>
					<label class="field-label" for="t-priority">Prioritas</label>
					<select class="field" id="t-priority" name="priority" bind:value={taskPriority}>
						<option value="medium">Sedang</option>
						<option value="high">Tinggi</option>
						<option value="low">Rendah</option>
					</select>
				</div>
				<div>
					<label class="field-label" for="t-assignee">Dikerjakan oleh</label>
					<select class="field" id="t-assignee" name="assigneeUserId" bind:value={taskAssignee}>
						<option value="">Berdua</option>
						{#each data.members ?? [] as member (member.id)}
							<option value={member.id}>{member.displayName}</option>
						{/each}
					</select>
				</div>
				<div class="sm:col-span-2">
					<label class="field-label" for="t-desc">Catatan</label>
					<input
						class="field"
						id="t-desc"
						name="description"
						maxlength={400}
						bind:value={taskDescription}
					/>
				</div>
			</div>
		</div>
		<div class="dialog-footer">
			<button type="button" class="btn-outline" onclick={() => taskDialog?.close()}>Batal</button>
			<button type="submit" class="btn-primary">
				{editingId ? 'Simpan perubahan' : 'Simpan tugas'}
			</button>
		</div>
	</form>
</dialog>
