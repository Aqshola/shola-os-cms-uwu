import { fileURLToPath } from "node:url";
import type { PluginDescriptor } from "emdash";

export function sholaNotesPlugin(): PluginDescriptor {
	return {
		id: "shola-notes",
		version: "1.0.0",
		format: "standard",
		entrypoint: fileURLToPath(new URL("./sandbox-entry.ts", import.meta.url)),
		options: {},
		capabilities: [],
		storage: {
			notes: {
				indexes: ["updatedAt", "createdAt"],
			},
		},
		adminPages: [{ path: "/", label: "Notes", icon: "file-text" }],
	};
}
