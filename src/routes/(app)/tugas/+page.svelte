<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import { backdropClose } from '$lib/actions/backdrop-close';
	import { formatIdr, formatShortDate, shortUrlLabel, urlOrNull } from '$lib/format';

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

	let taskDialog: HTMLDialogElement | undefined = $state();
	let categoryDialog: HTMLDialogElement | undefined = $state();
	let activeCategory = $state('');
	const openTask = (id: string) => {
		activeCategory = id;
		taskDialog?.showModal();
	};
</script>

<div class="flex flex-col gap-gutter-lg">
	<div class="flex flex-wrap items-end justify-between gap-gutter-md">
		<div>
			<h2 class="font-headline text-headline-md text-on-surface">Daftar Tugas</h2>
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

	<section class="grid grid-cols-1 xl:grid-cols-2 gap-gutter-lg items-start">
		{#each categories as category (category.id)}
			<article class="surface-card overflow-hidden">
				<header
					class="flex items-center justify-between gap-gutter-sm px-gutter-lg py-gutter-md border-b border-outline-variant"
				>
					<div>
						<h3 class="font-title text-title-md text-on-surface">{category.name}</h3>
						<p class="font-body text-body-sm text-on-surface-variant tabular-nums">
							{doneCount(category)}/{category.tasks.length} selesai
						</p>
					</div>
					<button
						type="button"
						class="icon-btn"
						aria-label="Tambah tugas"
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
							<form method="POST" action="?/remove" use:enhance>
								<input type="hidden" name="id" value={task.id} />
								<button type="submit" class="icon-btn" aria-label="Hapus tugas"
									><Icon symbol="delete" size={18} /></button
								>
							</form>
						</li>
					{:else}
						<li class="px-gutter-lg py-gutter-lg font-body text-body-sm text-on-surface-variant">
							Belum ada tugas di kategori ini.
						</li>
					{/each}
				</ul>
			</article>
		{:else}
			<div
				class="surface-card p-gutter-xl text-center font-body text-body-md text-on-surface-variant xl:col-span-2"
			>
				Belum ada kategori checklist. Buat kategori pertama untuk mulai menyusun tugas.
			</div>
		{/each}
	</section>
</div>

<dialog bind:this={categoryDialog} class="dialog" use:backdropClose>
	<form method="POST" action="?/addCategory" use:enhance class="flex flex-col gap-gutter-md">
		<h3 class="font-headline text-headline-sm text-on-surface">Kategori checklist</h3>
		<div>
			<label class="field-label" for="c-name">Nama kategori</label>
			<input
				class="field"
				id="c-name"
				name="name"
				required
				maxlength={80}
				placeholder="Persiapan Akad"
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

<dialog bind:this={taskDialog} class="dialog" use:backdropClose>
	<form method="POST" action="?/addTask" use:enhance class="flex flex-col gap-gutter-md">
		<h3 class="font-headline text-headline-sm text-on-surface">Tugas baru</h3>
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
			<div class="sm:col-span-2">
				<label class="field-label" for="t-title">Judul tugas</label>
				<input class="field" id="t-title" name="title" required maxlength={160} />
			</div>
			<div>
				<label class="field-label" for="t-cat">Kategori</label>
				<select class="field" id="t-cat" name="categoryId" required bind:value={activeCategory}>
					{#each categories as category (category.id)}
						<option value={category.id}>{category.name}</option>
					{/each}
				</select>
			</div>
			<div>
				<label class="field-label" for="t-due">Tenggat</label>
				<input class="field" id="t-due" name="dueDate" type="date" />
			</div>
			<div>
				<label class="field-label" for="t-priority">Prioritas</label>
				<select class="field" id="t-priority" name="priority">
					<option value="medium">Sedang</option>
					<option value="high">Tinggi</option>
					<option value="low">Rendah</option>
				</select>
			</div>
			<div>
				<label class="field-label" for="t-assignee">Dikerjakan oleh</label>
				<select class="field" id="t-assignee" name="assigneeUserId">
					<option value="">Berdua</option>
					{#each data.members ?? [] as member (member.id)}
						<option value={member.id}>{member.displayName}</option>
					{/each}
				</select>
			</div>
			<div class="sm:col-span-2">
				<label class="field-label" for="t-desc">Catatan</label>
				<input class="field" id="t-desc" name="description" maxlength={400} />
			</div>
		</div>
		<div class="flex justify-end gap-gutter-sm">
			<button type="button" class="btn-outline" onclick={() => taskDialog?.close()}>Batal</button>
			<button type="submit" class="btn-primary">Simpan tugas</button>
		</div>
	</form>
</dialog>
