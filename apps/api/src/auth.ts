import { betterAuth } from "better-auth"
import { emailOTP } from "better-auth/plugins"
import { Pool } from "pg"
import nodemailer from "nodemailer"
import { DEFAULT_DATABASE_URL } from "./db/index"

export const appOrigin = new URL(process.env.APP_BASE_URL || "http://localhost:5173").origin
const production = process.env.NODE_ENV === "production"
const secret = process.env.BETTER_AUTH_SECRET
if (production && (!secret || secret.length < 32)) throw new Error("Set BETTER_AUTH_SECRET for production")

const pool = new Pool({ connectionString: process.env.DATABASE_URL || DEFAULT_DATABASE_URL })
const mailer = nodemailer.createTransport(process.env.SMTP_URL || "smtp://localhost:1025")

export function sendMail(to: string, subject: string, text: string) {
	return mailer.sendMail({ from: process.env.MAIL_FROM || "Adenda <no-reply@localhost>", to, subject, text })
}

export const auth = betterAuth({
	baseURL: process.env.AUTH_BASE_URL || appOrigin,
	trustedOrigins: [appOrigin],
	secret: secret || "development-only-change-me-before-deploy",
	advanced: { useSecureCookies: production },
	rateLimit: { enabled: true },
	database: pool,
	emailAndPassword: { enabled: false },
	plugins: [emailOTP({
		allowedAttempts: 5,
		storeOTP: "hashed",
		async sendVerificationOTP({ email, otp }) {
			await sendMail(email, "Your Adenda sign-in code", `Your Adenda sign-in code is ${otp}. It expires soon.`)
		},
	})],
})
