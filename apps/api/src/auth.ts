import { betterAuth } from "better-auth"
import { emailOTP } from "better-auth/plugins"
import nodemailer from "nodemailer"
import { Pool } from "pg"
import { DEFAULT_DATABASE_URL } from "./db/index"

export const appOrigin = new URL(
	process.env.APP_BASE_URL || "http://localhost:5173",
).origin
const production = process.env.NODE_ENV === "production"
const secret = process.env.BETTER_AUTH_SECRET
if (production && (!secret || secret.length < 32))
	throw new Error("Set BETTER_AUTH_SECRET for production")

function parseOrigin(raw: string): string | null {
	try {
		return new URL(raw.trim()).origin
	} catch {
		return null
	}
}

export function getTrustedOrigins(): string[] {
	const origins = new Set<string>([appOrigin])
	const extra = [
		process.env.AUTH_BASE_URL,
		...(process.env.CORS_ORIGIN || "").split(","),
	]
	for (const raw of extra) {
		if (!raw || raw.trim() === "*") continue
		const parsed = parseOrigin(raw)
		if (parsed) origins.add(parsed)
	}
	if (!production) {
		if (origins.has("http://localhost:5173"))
			origins.add("http://127.0.0.1:5173")
		if (origins.has("http://127.0.0.1:5173"))
			origins.add("http://localhost:5173")
		if (origins.has("http://localhost:8080"))
			origins.add("http://127.0.0.1:8080")
		if (origins.has("http://127.0.0.1:8080"))
			origins.add("http://localhost:8080")
	}
	return [...origins]
}

const pool = new Pool({
	connectionString: process.env.DATABASE_URL || DEFAULT_DATABASE_URL,
})
const mailer = nodemailer.createTransport(
	process.env.SMTP_URL || "smtp://localhost:1025",
)

export function sendMail(to: string, subject: string, text: string) {
	return mailer.sendMail({
		from: process.env.MAIL_FROM || "Adenda <no-reply@localhost>",
		to,
		subject,
		text,
	})
}

export const auth = betterAuth({
	baseURL: process.env.AUTH_BASE_URL || appOrigin,
	trustedOrigins: getTrustedOrigins,
	secret: secret || "development-only-change-me-before-deploy",
	advanced: { useSecureCookies: production },
	rateLimit: { enabled: true },
	database: pool,
	emailAndPassword: { enabled: false },
	plugins: [
		emailOTP({
			allowedAttempts: 5,
			storeOTP: "hashed",
			async sendVerificationOTP({ email, otp }) {
				await sendMail(
					email,
					"Tu código para entrar a Adenda",
					`Tu código de acceso a Adenda es ${otp}. Caduca pronto.`,
				)
			},
		}),
	],
})
