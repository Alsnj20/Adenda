import { expect, test, type Page } from "@playwright/test"
import { Keypair } from "@stellar/stellar-sdk"
import { createHash } from "node:crypto"

const MAILPIT_URL = process.env.MAILPIT_URL || "http://localhost:8035"
const RUN_LIVE = process.env.ADENDA_E2E_LIVE === "1"

async function fetchLatestMailFor(
	email: string,
	predicate: (subject: string, text: string) => boolean,
	timeoutMs = 15_000,
): Promise<{ subject: string; text: string }> {
	const deadline = Date.now() + timeoutMs
	while (Date.now() < deadline) {
		const res = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=30`)
		if (res.ok) {
			const data = (await res.json()) as {
				messages?: Array<{
					ID: string
					Subject: string
					To: Array<{ Address: string }>
				}>
			}
			const matching = (data.messages ?? []).filter((m) =>
				m.To?.some((t) => t.Address.toLowerCase() === email.toLowerCase()),
			)
			for (const msg of matching) {
				const detailRes = await fetch(`${MAILPIT_URL}/api/v1/message/${msg.ID}`)
				if (!detailRes.ok) continue
				const detail = (await detailRes.json()) as {
					Subject?: string
					Text?: string
					HTML?: string
				}
				const text = detail.Text || detail.HTML || ""
				if (predicate(detail.Subject || msg.Subject || "", text)) {
					return { subject: detail.Subject || "", text }
				}
			}
		}
		await new Promise((r) => setTimeout(r, 400))
	}
	throw new Error(`Timed out waiting for Mailpit email to ${email}`)
}

async function signInWithMailpitOtp(page: Page, email: string) {
	await page.getByLabel("Correo electrónico").fill(email)
	await page.getByRole("button", { name: "Enviar código" }).click()
	const otpInput = page.getByLabel(/Código/)
	await expect(otpInput).toBeVisible()
	const mail = await fetchLatestMailFor(email, (_sub, text) =>
		/\b\d{6}\b/.test(text),
	)
	const code = mail.text.match(/\b(\d{6})\b/)?.[1]
	if (!code) throw new Error(`No 6-digit OTP found in email to ${email}`)
	await otpInput.fill(code)
	await page
		.getByRole("button", { name: /^(Entrar|Verificar y elegir rol)$/ })
		.click()
}

test("hybrid testnet keyring links wallet in 1 click via SEP-53 without Freighter popup", async ({
	page,
}) => {
	const kp = Keypair.random()
	const address = kp.publicKey()
	const projectId = "77777777-257e-42f4-8500-f16e50920b09"
	const message = "Adenda wallet verification for Testnet"
	let linked = false

	await page.addInitScript(
		({ actor }) => {
			localStorage.setItem("adenda:testnet-actors:v1", JSON.stringify([actor]))
			localStorage.setItem("adenda:active-actor-id:v1", actor.id)
			localStorage.setItem("adenda:wallet-mode:v1", "keyring")
		},
		{
			actor: {
				id: "demo-pm",
				label: "Empresa Demo",
				roleHint: "PM",
				publicKey: address,
				secret: kp.secret(),
			},
		},
	)

	await page.route("**/api/**", async (route) => {
		const path = new URL(route.request().url()).pathname
		switch (path) {
			case "/api/auth/get-session":
				return route.fulfill({
					json: { user: { id: "u-pm", email: "admin@adenda.test" } },
				})
			case "/api/business-applications":
				return route.fulfill({ json: { status: "approved" } })
			case "/api/events/summary":
				return route.fulfill({ json: { version: "v1" } })
			case `/api/rooms/${projectId}`:
				return route.fulfill({
					json: {
						projectId,
						name: "Portal Minero Demo",
						role: "business",
						status: "draft",
						joinCode: "demo1234",
						chainProjectId: null,
						contractId: null,
						wallets: linked ? [address] : [],
						members: [
							{ userId: "u-pm", email: "admin@adenda.test", role: "business" },
						],
						scope: null,
						deliverables: [],
					},
				})
			case "/api/wallets/challenge":
				expect(route.request().postDataJSON()).toEqual({ address })
				return route.fulfill({ json: { challengeId: "ch-1", message } })
			case "/api/wallets/verify": {
				const { challengeId, signature } = route.request().postDataJSON()
				expect(challengeId).toBe("ch-1")
				const digest = createHash("sha256")
					.update("Stellar Signed Message:\n")
					.update(message)
					.digest()
				expect(kp.verify(digest, Buffer.from(signature, "base64"))).toBe(true)
				linked = true
				return route.fulfill({ json: { publicKey: address } })
			}
			default:
				return route.fulfill({ json: { projects: [] } })
		}
	})

	await page.goto("/")
	await expect(
		page.getByRole("link", { name: "Entrar a Adenda", exact: true }),
	).toBeVisible()
	await page.goto(`/rooms/${projectId}`)
	await page.getByRole("button", { name: /Wallet/i }).first().click()
	await expect(page.getByText(address)).toBeVisible()
	await page.getByRole("button", { name: "Vincular wallet" }).first().click()
	await expect.poll(() => linked).toBe(true)
})

test.describe("live multi-browser hackathon rooms + Mailpit join links + role views", () => {
	test.skip(!RUN_LIVE, "Set ADENDA_E2E_LIVE=1 with Docker stack running")

	test("Admin creates room -> emails /join link -> Client & Provider join in parallel browsers with role-adaptive views & live sync", async ({
		browser,
	}) => {
		const runId = Date.now().toString(36)
		const clientEmail = `cliente.${runId}@adenda.test`
		const providerEmail = `datos.${runId}@adenda.test`
		const roomName = `Portal Minero ${runId}`

		const adminCtx = await browser.newContext()
		const adminPage = await adminCtx.newPage()

		await adminPage.goto("/")
		await expect(
			adminPage.getByRole("link", { name: "Entrar a Adenda", exact: true }),
		).toBeVisible()
		await adminPage
			.getByRole("link", { name: "Entrar a Adenda", exact: true })
			.click()
		await expect(adminPage).toHaveURL(/\/auth/)

		await signInWithMailpitOtp(adminPage, "admin@adenda.test")
		await expect(adminPage).toHaveURL(/\/overview/)
		await expect(
			adminPage.getByRole("link", { name: "Tesorería" }),
		).toBeVisible()

		await adminPage.goto("/proyectos")
		await adminPage.getByRole("button", { name: /Nuevo proyecto/i }).click()
		await adminPage.getByLabel("Nombre del proyecto").fill(roomName)
		await adminPage.getByRole("button", { name: "Crear proyecto" }).click()
		await expect(adminPage).toHaveURL(/\/rooms\//)
		await expect(
			adminPage.getByRole("heading", { name: roomName }),
		).toBeVisible()

		await adminPage.getByLabel("Correo destinatario").fill(clientEmail)
		await adminPage.getByLabel("Rol sugerido").selectOption("client")
		await adminPage.getByRole("button", { name: "Enviar enlace" }).click()
		await expect(adminPage.getByText(clientEmail).first()).toBeVisible()

		await adminPage.getByLabel("Correo destinatario").fill(providerEmail)
		await adminPage.getByLabel("Rol sugerido").selectOption("provider")
		await adminPage.getByRole("button", { name: "Enviar enlace" }).click()
		await expect(adminPage.getByText(providerEmail).first()).toBeVisible()

		const clientMail = await fetchLatestMailFor(clientEmail, (_sub, text) =>
			text.includes("/join/"),
		)
		const clientJoinUrl = clientMail.text.match(
			/https?:\/\/[^\s"'<>]+\/join\/[A-Za-z0-9._-]+(?:\?role=[a-z]+)?/,
		)?.[0]
		expect(clientJoinUrl).toBeTruthy()

		const providerMail = await fetchLatestMailFor(providerEmail, (_sub, text) =>
			text.includes("/join/"),
		)
		const providerJoinUrl = providerMail.text.match(
			/https?:\/\/[^\s"'<>]+\/join\/[A-Za-z0-9._-]+(?:\?role=[a-z]+)?/,
		)?.[0]
		expect(providerJoinUrl).toBeTruthy()

		const clientCtx = await browser.newContext()
		const clientPage = await clientCtx.newPage()
		await clientPage.goto(clientJoinUrl!)
		await expect(
			clientPage.getByRole("heading", { name: roomName }),
		).toBeVisible()
		await signInWithMailpitOtp(clientPage, clientEmail)
		await clientPage.getByRole("button", { name: /Entrar a la sala/i }).click()
		await expect(clientPage).toHaveURL(/\/rooms\//)
		await expect(
			clientPage.getByRole("link", { name: "Depósitos" }),
		).toBeVisible()
		await expect(
			clientPage.getByRole("link", { name: "Tesorería" }),
		).toHaveCount(0)

		await clientPage
			.getByRole("button", { name: "Vincular wallet" })
			.first()
			.click()
		await expect(clientPage.getByText(/Vinculada/).first()).toBeVisible({
			timeout: 10_000,
		})

		const providerCtx = await browser.newContext()
		const providerPage = await providerCtx.newPage()
		await providerPage.goto(providerJoinUrl!)
		await expect(
			providerPage.getByRole("heading", { name: roomName }),
		).toBeVisible()
		await signInWithMailpitOtp(providerPage, providerEmail)
		const clienteRadio = providerPage.getByRole("radio", { name: /Cliente/i })
		await expect(clienteRadio).toBeDisabled()
		await providerPage
			.getByRole("button", { name: /Entrar a la sala/i })
			.click()
		await expect(providerPage).toHaveURL(/\/rooms\//)
		await expect(
			providerPage.getByRole("link", { name: "Mis entregables" }),
		).toBeVisible()
		await expect(
			providerPage.getByRole("link", { name: "Depósitos" }),
		).toHaveCount(0)

		await expect(
			adminPage.getByText(clientEmail).first(),
		).toBeVisible({ timeout: 10_000 })
		await expect(
			adminPage.getByText(providerEmail).first(),
		).toBeVisible({ timeout: 10_000 })

		await providerCtx.close()
		await clientCtx.close()
		await adminCtx.close()
	})
})
