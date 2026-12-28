const MAX_TITLE_LENGTH = 200;
const MAX_CONTENT_LENGTH = 50_000;
const MAX_LIST_LIMIT = 100;
const MAX_NOTES = 200;

interface NoteRecord {
	title: string;
	content: string;
	createdAt: string;
	updatedAt: string;
}

interface RouteCtx {
	input?: unknown;
	request?: {
		url: string;
		method: string;
		headers: Record<string, string>;
	};
}

interface NotesStorage {
	get(id: string): Promise<NoteRecord | null>;
	put(id: string, data: NoteRecord): Promise<void>;
	count(): Promise<number>;
	query(options?: {
		orderBy?: Record<string, "asc" | "desc">;
		limit?: number;
		cursor?: string;
	}): Promise<{
		items: Array<{ id: string; data: NoteRecord }>;
		cursor?: string;
		hasMore: boolean;
	}>;
}

interface PluginCtx {
	storage: {
		notes: NotesStorage;
	};
}

function toNoteResponse(id: string, data: NoteRecord) {
	return {
		id,
		title: data.title,
		content: data.content,
		createdAt: data.createdAt,
		updatedAt: data.updatedAt,
	};
}

function validateFields(input: Record<string, unknown> | undefined) {
	const rawTitle = typeof input?.title === "string" ? input.title.trim() : "";
	const rawContent = typeof input?.content === "string" ? input.content : "";

	if (!rawTitle) {
		return { error: "Title is required" as const };
	}
	if (rawTitle.length > MAX_TITLE_LENGTH) {
		return { error: `Title exceeds maximum length of ${MAX_TITLE_LENGTH} characters` as const };
	}
	if (rawContent.length > MAX_CONTENT_LENGTH) {
		return { error: `Content exceeds maximum length of ${MAX_CONTENT_LENGTH} characters` as const };
	}

	return { title: rawTitle, content: rawContent };
}

export default {
	routes: {
		list: {
			public: true,
			handler: async (routeCtx: RouteCtx, ctx: PluginCtx) => {
				const input = (routeCtx.input ?? {}) as { limit?: number; cursor?: string };
				const limit = Math.max(1, Math.min(Number(input.limit) || MAX_LIST_LIMIT, MAX_LIST_LIMIT));
				const cursor = typeof input.cursor === "string" ? input.cursor : undefined;

				const result = await ctx.storage.notes.query({
					orderBy: { updatedAt: "desc" },
					limit,
					cursor,
				});

				return {
					items: result.items.map((item) => toNoteResponse(item.id, item.data)),
					cursor: result.cursor,
					hasMore: result.hasMore,
				};
			},
		},

		create: {
			public: true,
			handler: async (routeCtx: RouteCtx, ctx: PluginCtx) => {
				const validated = validateFields(routeCtx.input as Record<string, unknown> | undefined);
				if ("error" in validated) {
					return { success: false, error: validated.error };
				}

				const totalNotes = await ctx.storage.notes.count();
				if (totalNotes >= MAX_NOTES) {
					return { success: false, error: `Maximum number of notes (${MAX_NOTES}) reached` };
				}

				const now = new Date().toISOString();
				const id = crypto.randomUUID();
				const record: NoteRecord = {
					title: validated.title,
					content: validated.content,
					createdAt: now,
					updatedAt: now,
				};

				await ctx.storage.notes.put(id, record);
				return { success: true, item: toNoteResponse(id, record) };
			},
		},

		update: {
			public: true,
			handler: async (routeCtx: RouteCtx, ctx: PluginCtx) => {
				const input = routeCtx.input as Record<string, unknown> | undefined;
				const id = typeof input?.id === "string" ? input.id.trim() : "";
				if (!id) {
					return { success: false, error: "Note id is required" };
				}

				const validated = validateFields(input);
				if ("error" in validated) {
					return { success: false, error: validated.error };
				}

				const existing = await ctx.storage.notes.get(id);
				if (!existing) {
					return { success: false, error: "Note not found" };
				}

				const record: NoteRecord = {
					title: validated.title,
					content: validated.content,
					createdAt: existing.createdAt ?? new Date().toISOString(),
					updatedAt: new Date().toISOString(),
				};

				await ctx.storage.notes.put(id, record);
				return { success: true, item: toNoteResponse(id, record) };
			},
		},

		admin: {
			handler: async (_routeCtx: RouteCtx, ctx: PluginCtx) => {
				const result = await ctx.storage.notes.query({
					orderBy: { updatedAt: "desc" },
					limit: 50,
				});

				return {
					blocks: [
						{ type: "header", text: "Shola OS Notes" },
						{
							type: "table",
							blockId: "shola-notes-table",
							columns: [
								{ key: "title", label: "Title", format: "text" },
								{ key: "content", label: "Content", format: "text" },
								{ key: "updatedAt", label: "Updated", format: "relative_time" },
							],
							rows: result.items.map((item) => ({
								id: item.id,
								...item.data,
							})),
						},
					],
				};
			},
		},
	},
};
