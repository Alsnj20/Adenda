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
	await expect(page.getByLabel("Código", { exact: true })).toBeVisible()
	const mail = await fetchLatestMailFor(email, (_sub, text) =>
		/\b\d{6}\b/.test(text),
	)
	const code = mail.text.match(/\b(\d{6})\b/)?.[1]
	if (!code) throw new Error(`No 6-digit OTP found in email to ${email}`)
	await page.getByLabel("Código", { exact: true }).fill(code)
	await page.getByRole("button", { name: "Entrar", exact: true }).click()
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
					json: { user: { id: "u-pm", email: "pm@adenda.demo" } },
				})
			case "/api/company/request":
				return route.fulfill({ json: { status: "approved" } })
			case `/api/rooms/${projectId}`:
				return route.fulfill({
					json: {
						projectId,
						name: "Portal Minero Demo",
						role: "business",
						status: "draft",
						chainProjectId: null,
						contractId: null,
						wallets: linked ? [address] : [],
						members: [
							{ userId: "u-pm", email: "pm@adenda.demo", role: "business" },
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
	await page.getByRole("button", { name: "Vincular wallet" }).click()
	await expect.poll(() => linked).toBe(true)
})

test.describe("live hackathon rooms + Mailpit + hybrid keyring flow", () => {
	test.skip(!RUN_LIVE, "Set ADENDA_E2E_LIVE=1 with Docker stack running")

	test("Landing -> Mailpit OTP -> Create Room -> Invite Client -> Hybrid SEP-53 Wallet Link", async ({
		browser,
	}) => {
		const runId = Date.now().toString(36)
		const companyEmail = `empresa.${runId}@adenda.test`
		const clientEmail = `cliente.${runId}@adenda.test`
		const roomName = `Portal Minero ${runId}`

		const companyCtx = await browser.newContext()
		const page = await companyCtx.newPage()

		await page.goto("/")
		await expect(
			page.getByRole("link", { name: "Entrar a Adenda", exact: true }),
		).toBeVisible()
		await page.getByRole("link", { name: "Entrar a Adenda", exact: true }).click()
		await expect(page).toHaveURL(/\/auth/)

		await signInWithMailpitOtp(page, companyEmail)
		await expect(page).toHaveURL(/\/overview/)

		await page.goto("/configuracion")
		await page.getByRole("button", { name: "Solicitar acceso" }).click()
		await expect(page.getByText(/revisión/i).first()).toBeVisible()

		const adminCtx = await browser.newContext()
		const adminPage = await adminCtx.newPage()
		await adminPage.goto("/auth")
		await signInWithMailpitOtp(adminPage, "admin@adenda.test")
		await expect(adminPage).toHaveURL(/\/overview/)
		await adminPage.goto("/proyectos")
		const solicitudesRegion = adminPage.getByRole("region", {
			name: "Solicitudes de empresa",
		})
		await expect(solicitudesRegion.getByText(companyEmail)).toBeVisible({
			timeout: 10_000,
		})
		await solicitudesRegion
			.locator("div", { hasText: companyEmail })
			.getByRole("button", { name: "Aprobar" })
			.first()
			.click()
		await adminCtx.close()

		await page.goto("/proyectos")
		await page.getByRole("button", { name: /Nuevo proyecto/i }).click()
		await page.getByLabel("Nombre del proyecto").fill(roomName)
		await page.getByRole("button", { name: "Crear proyecto" }).click()
		await expect(page).toHaveURL(/\/rooms\//)
		await expect(page.getByRole("heading", { name: roomName })).toBeVisible()

		await page.getByLabel("Correo de la persona invitada").fill(clientEmail)
		await page.getByRole("button", { name: "Enviar invitación" }).click()
		await expect(page.getByText("Invitación enviada.")).toBeVisible()

		const inviteMail = await fetchLatestMailFor(clientEmail, (_sub, text) =>
			text.includes("/invite?token="),
		)
		const inviteUrl = inviteMail.text.match(
			/https?:\/\/[^\s"'<>]+\/invite\?token=[A-Za-z0-9._-]+/,
		)?.[0]
		expect(inviteUrl).toBeTruthy()

		await page.getByRole("button", { name: /Wallet/i }).first().click()
		await page.getByRole("button", { name: "Vincular wallet" }).click()
		await expect(page.getByText(/Vinculada/)).toBeVisible({ timeout: 10_000 })

		const clientCtx = await browser.newContext()
		const clientPage = await clientCtx.newPage()
		await clientPage.goto(inviteUrl!)
		await expect(clientPage.getByLabel("Correo electrónico")).toHaveValue(
			clientEmail,
		)
		await clientPage.getByRole("button", { name: "Enviar código" }).click()
		await expect(
			clientPage.getByLabel("Código", { exact: true }),
		).toBeVisible()
		const clientOtpMail = await fetchLatestMailFor(clientEmail, (_sub, text) =>
			/\b\d{6}\b/.test(text),
		)
		const clientOtp = clientOtpMail.text.match(/\b(\d{6})\b/)?.[1]
		expect(clientOtp).toBeTruthy()
		await clientPage.getByLabel("Código", { exact: true }).fill(clientOtp!)
		await clientPage.getByRole("button", { name: "Entrar", exact: true }).click()

		await expect(clientPage).toHaveURL(/\/rooms\//)
		await expect(
			clientPage.getByRole("heading", { name: roomName }),
		).toBeVisible()

		await clientPage.getByRole("button", { name: /Cliente/i }).first().click()
		await clientPage.getByRole("button", { name: "Vincular wallet" }).click()
		await expect(clientPage.getByText(/Vinculada/)).toBeVisible({
			timeout: 10_000,
		})

		await clientCtx.close()
		await companyCtx.close()
	})
})
