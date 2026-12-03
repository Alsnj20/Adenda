import { betterAuth } from "better-auth"
import { emailOTP } from "better-auth/plugins"
import { Pool } from "pg"
import nodemailer from "nodemailer"

const pool = new Pool({ connectionString: process.env.DATABASE_URL || "postgres://adenda:adenda@localhost:5439/adenda" })
const mailer = nodemailer.createTransport(process.env.SMTP_URL || "smtp://localhost:1025")

export function sendMail(to: string, subject: string, text: string) {
	return mailer.sendMail({ from: process.env.MAIL_FROM || "Adenda <no-reply@localhost>", to, subject, text })
}

export const auth = betterAuth({
	baseURL: process.env.AUTH_BASE_URL || "http://localhost:3001",
	secret: process.env.BETTER_AUTH_SECRET || "development-only-change-me-before-deploy",
	advanced: { useSecureCookies: process.env.NODE_ENV === "production" },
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
