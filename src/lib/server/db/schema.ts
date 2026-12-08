import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const now = () => sql`(unixepoch() * 1000)`;

const auditColumns = {
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now()),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull().default(now())
};

export const users = sqliteTable(
	'users',
	{
		id: text('id').primaryKey(),
		email: text('email').notNull(),
		displayName: text('display_name').notNull(),
		passwordHash: text('password_hash').notNull(),
		status: text('status', { enum: ['active', 'disabled'] })
			.notNull()
			.default('active'),
		lastLoginAt: integer('last_login_at', { mode: 'timestamp_ms' }),
		...auditColumns
	},
	(t) => [uniqueIndex('users_email_unique').on(t.email)]
);

export const sessions = sqliteTable(
	'sessions',
	{
		id: text('id').primaryKey(), // sha256 hash of the opaque cookie token
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		lastSeenAt: integer('last_seen_at', { mode: 'timestamp_ms' }).notNull().default(now()),
		userAgentSummary: text('user_agent_summary'),
		revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now())
	},
	(t) => [index('sessions_user_idx').on(t.userId)]
);

export const weddings = sqliteTable('weddings', {
	id: text('id').primaryKey(),
	title: text('title').notNull(),
	partnerOneName: text('partner_one_name'),
	partnerTwoName: text('partner_two_name'),
	weddingDate: integer('wedding_date', { mode: 'timestamp_ms' }),
	timezone: text('timezone').notNull().default('Asia/Jakarta'),
	location: text('location'),
	createdBy: text('created_by').references(() => users.id),
	...auditColumns
});

export const weddingMembers = sqliteTable(
	'wedding_members',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		role: text('role', { enum: ['owner', 'member'] })
			.notNull()
			.default('member'),
		status: text('status', { enum: ['invited', 'active', 'removed'] })
			.notNull()
			.default('active'),
		joinedAt: integer('joined_at', { mode: 'timestamp_ms' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now())
	},
	(t) => [
		uniqueIndex('wedding_members_unique').on(t.weddingId, t.userId),
		index('wedding_members_user_idx').on(t.userId)
	]
);

export const invitations = sqliteTable(
	'invitations',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		invitedEmail: text('invited_email').notNull(),
		tokenHash: text('token_hash').notNull(),
		role: text('role', { enum: ['owner', 'member'] })
			.notNull()
			.default('member'),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		acceptedAt: integer('accepted_at', { mode: 'timestamp_ms' }),
		revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
		invitedBy: text('invited_by').references(() => users.id),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now())
	},
	(t) => [uniqueIndex('invitations_token_unique').on(t.tokenHash)]
);

export const budgetCategories = sqliteTable(
	'budget_categories',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sortOrder: integer('sort_order').notNull().default(0),
		isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
		...auditColumns
	},
	(t) => [index('budget_categories_wedding_idx').on(t.weddingId, t.sortOrder)]
);

export const vendors = sqliteTable(
	'vendors',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		category: text('category').notNull().default('Lainnya'),
		contactName: text('contact_name'),
		phone: text('phone'),
		email: text('email'),
		url: text('website_or_social_url'),
		address: text('address'),
		notes: text('notes'),
		status: text('status', {
			enum: ['considering', 'contacted', 'shortlisted', 'selected', 'rejected']
		})
			.notNull()
			.default('considering'),
		createdBy: text('created_by').references(() => users.id),
		updatedBy: text('updated_by').references(() => users.id),
		...auditColumns
	},
	(t) => [index('vendors_wedding_idx').on(t.weddingId, t.status)]
);

export const budgetItems = sqliteTable(
	'budget_items',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		categoryId: text('category_id')
			.notNull()
			.references(() => budgetCategories.id, { onDelete: 'restrict' }),
		title: text('title').notNull(),
		description: text('description'),
		ownershipType: text('ownership_type', { enum: ['shared', 'individual'] })
			.notNull()
			.default('shared'),
		ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'restrict' }),
		plannedAmount: integer('planned_amount').notNull().default(0),
		committedAmount: integer('committed_amount'),
		vendorId: text('vendor_id').references(() => vendors.id, { onDelete: 'set null' }),
		dueDate: integer('due_date', { mode: 'timestamp_ms' }),
		status: text('status', { enum: ['planned', 'confirmed', 'cancelled'] })
			.notNull()
			.default('planned'),
		createdBy: text('created_by').references(() => users.id),
		updatedBy: text('updated_by').references(() => users.id),
		...auditColumns
	},
	(t) => [
		index('budget_items_wedding_idx').on(t.weddingId, t.categoryId),
		check('budget_items_planned_nonneg', sql`${t.plannedAmount} >= 0`),
		check(
			'budget_items_committed_nonneg',
			sql`${t.committedAmount} IS NULL OR ${t.committedAmount} >= 0`
		),
		check(
			'budget_items_ownership',
			sql`(${t.ownershipType} = 'shared' AND ${t.ownerUserId} IS NULL) OR (${t.ownershipType} = 'individual' AND ${t.ownerUserId} IS NOT NULL)`
		)
	]
);

export const fundingSources = sqliteTable(
	'funding_sources',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		ownershipType: text('ownership_type', { enum: ['shared', 'individual'] })
			.notNull()
			.default('shared'),
		ownerUserId: text('owner_user_id').references(() => users.id, { onDelete: 'restrict' }),
		openingBalanceAmount: integer('opening_balance_amount').notNull().default(0),
		notes: text('notes'),
		isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
		...auditColumns
	},
	(t) => [
		index('funding_sources_wedding_idx').on(t.weddingId),
		check(
			'funding_sources_ownership',
			sql`(${t.ownershipType} = 'shared' AND ${t.ownerUserId} IS NULL) OR (${t.ownershipType} = 'individual' AND ${t.ownerUserId} IS NOT NULL)`
		)
	]
);

export const payments = sqliteTable(
	'payments',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		budgetItemId: text('budget_item_id')
			.notNull()
			.references(() => budgetItems.id, { onDelete: 'restrict' }),
		amount: integer('amount').notNull(),
		paidAt: integer('paid_at', { mode: 'timestamp_ms' }).notNull(),
		payerUserId: text('payer_user_id').references(() => users.id, { onDelete: 'set null' }),
		fundingSourceId: text('funding_source_id').references(() => fundingSources.id, {
			onDelete: 'set null'
		}),
		paymentMethod: text('payment_method'),
		referenceNumber: text('reference_number'),
		notes: text('notes'),
		createdBy: text('created_by').references(() => users.id),
		updatedBy: text('updated_by').references(() => users.id),
		...auditColumns
	},
	(t) => [
		index('payments_wedding_paid_idx').on(t.weddingId, t.paidAt),
		index('payments_item_idx').on(t.budgetItemId),
		check('payments_amount_positive', sql`${t.amount} > 0`)
	]
);

export const vendorQuotes = sqliteTable(
	'vendor_quotes',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		vendorId: text('vendor_id')
			.notNull()
			.references(() => vendors.id, { onDelete: 'cascade' }),
		packageName: text('package_name').notNull(),
		quotedAmount: integer('quoted_amount').notNull(),
		quoteDate: integer('quote_date', { mode: 'timestamp_ms' }),
		validUntil: integer('valid_until', { mode: 'timestamp_ms' }),
		includedServices: text('included_services'),
		excludedServices: text('excluded_services'),
		additionalCosts: integer('additional_costs'),
		notes: text('notes'),
		status: text('status', { enum: ['draft', 'active', 'selected', 'expired', 'rejected'] })
			.notNull()
			.default('active'),
		createdBy: text('created_by').references(() => users.id),
		updatedBy: text('updated_by').references(() => users.id),
		...auditColumns
	},
	(t) => [
		index('vendor_quotes_vendor_idx').on(t.vendorId),
		check('vendor_quotes_amount_nonneg', sql`${t.quotedAmount} >= 0`),
		check(
			'vendor_quotes_additional_nonneg',
			sql`${t.additionalCosts} IS NULL OR ${t.additionalCosts} >= 0`
		)
	]
);

export const checklistCategories = sqliteTable(
	'checklist_categories',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		sortOrder: integer('sort_order').notNull().default(0),
		...auditColumns
	},
	(t) => [index('checklist_categories_wedding_idx').on(t.weddingId, t.sortOrder)]
);

export const checklistTasks = sqliteTable(
	'checklist_tasks',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		categoryId: text('category_id')
			.notNull()
			.references(() => checklistCategories.id, { onDelete: 'restrict' }),
		title: text('title').notNull(),
		description: text('description'),
		dueDate: integer('due_date', { mode: 'timestamp_ms' }),
		priority: text('priority', { enum: ['low', 'medium', 'high'] })
			.notNull()
			.default('medium'),
		status: text('status', { enum: ['todo', 'in_progress', 'done', 'cancelled'] })
			.notNull()
			.default('todo'),
		assigneeType: text('assignee_type', { enum: ['both', 'user'] })
			.notNull()
			.default('both'),
		assigneeUserId: text('assignee_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
		createdBy: text('created_by').references(() => users.id),
		updatedBy: text('updated_by').references(() => users.id),
		...auditColumns
	},
	(t) => [
		index('checklist_tasks_wedding_idx').on(t.weddingId, t.status),
		index('checklist_tasks_due_idx').on(t.weddingId, t.dueDate),
		check(
			'checklist_tasks_assignee',
			sql`(${t.assigneeType} = 'both' AND ${t.assigneeUserId} IS NULL) OR (${t.assigneeType} = 'user' AND ${t.assigneeUserId} IS NOT NULL)`
		)
	]
);

export const documents = sqliteTable(
	'documents',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		originalFilename: text('original_filename').notNull(),
		storageKey: text('storage_key').notNull(),
		mimeType: text('mime_type').notNull(),
		fileSize: integer('file_size').notNull(),
		category: text('category').notNull().default('Lainnya'),
		relatedBudgetItemId: text('related_budget_item_id').references(() => budgetItems.id, {
			onDelete: 'set null'
		}),
		relatedPaymentId: text('related_payment_id').references(() => payments.id, {
			onDelete: 'set null'
		}),
		relatedChecklistTaskId: text('related_checklist_task_id').references(() => checklistTasks.id, {
			onDelete: 'set null'
		}),
		uploadedBy: text('uploaded_by').references(() => users.id),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now())
	},
	(t) => [
		uniqueIndex('documents_storage_key_unique').on(t.storageKey),
		index('documents_wedding_idx').on(t.weddingId, t.category)
	]
);

export const activityLogs = sqliteTable(
	'activity_logs',
	{
		id: text('id').primaryKey(),
		weddingId: text('wedding_id')
			.notNull()
			.references(() => weddings.id, { onDelete: 'cascade' }),
		actorUserId: text('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
		action: text('action').notNull(),
		entityType: text('entity_type').notNull(),
		entityId: text('entity_id').notNull(),
		summary: text('summary').notNull(),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now())
	},
	(t) => [index('activity_logs_wedding_idx').on(t.weddingId, t.createdAt)]
);

export type User = typeof users.$inferSelect;
export type Wedding = typeof weddings.$inferSelect;
export type WeddingMember = typeof weddingMembers.$inferSelect;
export type BudgetItem = typeof budgetItems.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Vendor = typeof vendors.$inferSelect;
export type VendorQuote = typeof vendorQuotes.$inferSelect;
export type ChecklistTask = typeof checklistTasks.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
