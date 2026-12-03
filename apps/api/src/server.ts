import { boot } from "./entries/server"

export { createApp } from "./workflow"

if (import.meta.main) {
	await boot()
}
