import { boot } from "./entries/server"

export { createApp } from "./http/routes"

if (import.meta.main) {
	await boot()
}
