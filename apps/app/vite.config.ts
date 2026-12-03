import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import wasm from "vite-plugin-wasm"

// https://vite.dev/config/
// NOTE: no node polyfill plugin on purpose. Every `buffer` consumer imports
// it explicitly and it resolves from the dependency trees (pnpm store +
// generated clients ship their own copy). The plugin's bare-specifier
// rewrite breaks resolution from nested client trees under Vite 8.
export default defineConfig({
	plugins: [react(), wasm(), tailwindcss()],
	build: {
		target: "esnext",
	},
	optimizeDeps: {
		exclude: ["@stellar/stellar-xdr-json"],
	},
	define: {
		global: "window",
	},
	envPrefix: "PUBLIC_",
	server: {
		proxy: {
			"/api": {
				target: process.env.ADENDA_API_PROXY || "http://localhost:3001",
			},
			"/friendbot": {
				target: "http://localhost:8000/friendbot",
				changeOrigin: true,
			},
		},
	},
})
