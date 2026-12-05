import { boot } from "./entries/server"

export { createApp } from "./bootstrap/app"

if (import.meta.main) {
	await boot()
}
