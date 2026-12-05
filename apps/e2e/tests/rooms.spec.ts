import { expect, test } from "@playwright/test"
import { Keypair, Networks } from "@stellar/stellar-sdk"
import { createHash } from "node:crypto"
import { connectFakeFreighter } from "../util/fake-freighter"

test("an anonymous visitor is redirected to email sign-in", async ({ page }) => {
	await page.route("**/api/auth/get-session", (route) => route.fulfill({ json: null }))
	await page.goto("/proyectos")
	await expect(page).toHaveURL(/\/auth(?:\?next=%2Fproyectos)?$/)
	await expect(page.getByRole("heading", { name: "Entrar a Adenda" })).toBeVisible()
	await expect(page.getByLabel("Correo electrónico")).toBeEditable()
})

test("an invited provider enters a room with an email code before connecting a wallet", async ({ page }) => {
	const email = "provider@example.test"
	const projectId = "5cc30ef9-257e-42f4-8500-f16e50920b09"
	let signedIn = false
	const operations: string[] = []

	await page.route("**/api/**", async (route) => {
		const request = route.request()
		const path = new URL(request.url()).pathname
		operations.push(path)
		switch (path) {
			case "/api/auth/get-session":
				return route.fulfill({ json: signedIn ? { user: { id: "provider", email } } : null })
			case "/api/invitations/preview":
				expect(new URL(request.url()).searchParams.get("token")).toBe("sample-token")
				return route.fulfill({ json: { email } })
			case "/api/auth/email-otp/send-verification-otp":
				expect(request.postDataJSON()).toEqual({ email, type: "sign-in" })
				return route.fulfill({ json: { success: true } })
			case "/api/auth/sign-in/email-otp":
				expect(request.postDataJSON()).toEqual({ email, otp: "123456" })
				signedIn = true
				return route.fulfill({ json: { user: { id: "provider", email } } })
			case "/api/invitations/accept":
				expect(signedIn).toBe(true)
				expect(request.postDataJSON()).toEqual({ token: "sample-token" })
				return route.fulfill({ json: { projectId } })
			case `/api/rooms/${projectId}`:
				return route.fulfill({ json: {
					projectId, name: "Casa Cordillera", role: "provider", status: "draft",
					chainProjectId: null, contractId: null, wallets: [], members: [], scope: null,
					deliverables: [],
				} })
			default:
				return route.fulfill({ status: 403, json: { error: "Permission required" } })
		}
	})

	await page.goto("/invite?token=sample-token")
	await expect(page.getByLabel("Correo electrónico")).toHaveValue(email)
	await page.getByRole("button", { name: "Enviar código" }).click()
	await page.getByLabel("Código", { exact: true }).fill("123456")
	await page.getByRole("button", { name: "Entrar", exact: true }).click()

	await expect(page).toHaveURL(new RegExp(`/rooms/${projectId}$`))
	await expect(page.getByRole("heading", { name: "Casa Cordillera" })).toBeVisible()
	expect(operations.some((path) => path.includes("/wallet"))).toBe(false)
})

for (const scenario of ["approve", "decline", "wrong network"] as const) {
	test(`wallet linking handles ${scenario}`, async ({ page }) => {
		const keypair = Keypair.random()
		const address = keypair.publicKey()
		await connectFakeFreighter(page, keypair, {
			onSign: scenario === "decline" ? "decline" : "approve",
			network: scenario === "wrong network" ? Networks.PUBLIC : Networks.TESTNET,
		})
		const projectId = "5cc30ef9-257e-42f4-8500-f16e50920b09"
		const message = "Adenda wallet verification for Testnet"
		let requested = false
		let linked = false
		await page.route("**/api/**", async (route) => {
			switch (new URL(route.request().url()).pathname) {
				case "/api/auth/get-session":
					return route.fulfill({ json: { user: { id: "provider", email: "provider@example.test" } } })
				case `/api/rooms/${projectId}`:
					return route.fulfill({ json: {
						projectId, name: "Casa Cordillera", role: "provider", status: "draft",
						wallets: linked ? [address] : [], members: [], scope: null, deliverables: [],
					} })
				case "/api/wallets/challenge":
					requested = true
					expect(route.request().postDataJSON()).toEqual({ address })
					return route.fulfill({ json: { challengeId: "challenge", message } })
				case "/api/wallets/verify": {
					const { challengeId, signature } = route.request().postDataJSON()
					expect(challengeId).toBe("challenge")
					const digest = createHash("sha256").update("Stellar Signed Message:\n").update(message).digest()
					expect(keypair.verify(digest, Buffer.from(signature, "base64"))).toBe(true)
					linked = true
					return route.fulfill({ json: { publicKey: address } })
				}
				default:
					return route.fulfill({ status: 404, json: { error: "Unknown test route" } })
			}
		})

		await page.goto(`/rooms/${projectId}`)
		if (scenario === "wrong network") {
			await expect(page.getByText("Selecciona Testnet antes de firmar.")).toBeVisible()
			await expect(page.getByRole("button", { name: "Vincular wallet" }).first()).toBeDisabled()
			expect(requested).toBe(false)
			return
		}
		await page.getByRole("button", { name: "Vincular wallet" }).first().click()
		if (scenario === "approve") {
			await expect.poll(() => linked).toBe(true)
		} else {
			await expect(page.getByRole("alert")).toBeVisible()
			expect(linked).toBe(false)
		}
		expect(requested).toBe(true)
	})
}
