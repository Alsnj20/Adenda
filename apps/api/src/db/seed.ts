import { createPgPool, runMigrations } from "./index"
import { upsertAmendment, upsertNode } from "./repo-nodes"
import { upsertProject } from "./repo-projects"

export const CANONICAL_SEED_PROJECTS = [
	{
		pid: 1,
		name: "AndesTech — Portal Minero",
		client: "Minera del Sur S.A.",
		description: "Plataforma de monitoreo operativo y reportería en tiempo real para faenas mineras.",
		nodes: [
			{ nid: 1, title: "Datos", description: "Ingesta ETL, modelo de telemetría y API de consultas ($4,000)." },
			{ nid: 2, title: "Diseño UI", description: "Sistema de diseño y pantallas operativas del portal ($3,000)." },
			{ nid: 3, title: "Auditoría", description: "Auditoría de seguridad, pruebas de carga y QA integral ($3,000)." },
			{ nid: 4, title: "Redacción", description: "Manual operativo y documentación técnica independiente ($1,500)." },
		],
		amendments: [
			{
				aid: 1,
				title: "Adenda #1 · v1→v2 — Módulo reportes PDF",
				rationale: "El cliente solicita agregar exportación de reportes PDF regulatorios con impacto en Datos (+$1,000), Diseño UI (+$600) y Auditoría (+$400).",
			},
		],
	},
	{
		pid: 2,
		name: "SolarGrid — Parque Fotovoltaico Atacama",
		client: "Energía Atacama SpA",
		description: "Ingeniería eléctrica, montaje de inversores y certificación SEC para planta solar de 12 MW en Atacama.",
		nodes: [
			{ nid: 1, title: "Ingeniería Eléctrica", description: "Diseño unilineal, estudio de cortocircuito y planos de interconexión." },
			{ nid: 2, title: "Inversores y Montaje", description: "Suministro e instalación de inversores trifásicos y tableros DC/AC." },
			{ nid: 3, title: "Certificación SEC", description: "Pruebas de puesta en servicio e inscripción TE4 ante la SEC." },
		],
		amendments: [
			{
				aid: 1,
				title: "Adenda #1 · Ampliación Subestación +$2,500",
				rationale: "Ampliación de celda de media tensión y protecciones adicionales en la subestación (+$2,500 USDC).",
			},
		],
	},
	{
		pid: 3,
		name: "BioLab — Plataforma Genómica",
		client: "BioLab Diagnostics S.A.",
		description: "Pipeline de secuenciación NGS, análisis bioinformático con IA y validación clínica certificada.",
		nodes: [
			{ nid: 1, title: "Secuenciación NGS", description: "Ingesta de lecturas FASTQ, control de calidad y alineamiento de genoma." },
			{ nid: 2, title: "Pipeline IA", description: "Modelo de clasificación de variantes patogénicas y panel de interpretación." },
			{ nid: 3, title: "Validación Clínica", description: "Validación cruzada con cohortes de referencia y auditoría de trazabilidad." },
		],
		amendments: [],
	},
	{
		pid: 4,
		name: "AgroChain — Trazabilidad Café",
		client: "Cooperativa Cafetalera Andina",
		description: "Red de sensores IoT en fincas de origen, registro inmutable en Soroban y aplicación móvil para exportadores.",
		nodes: [
			{ nid: 1, title: "Sensores IoT", description: "Despliegue de nodos de humedad, temperatura y geolocalización de lotes." },
			{ nid: 2, title: "Backend Soroban", description: "Indexación de eventos de cosecha, certificaciones de origen y API REST." },
			{ nid: 3, title: "App Móvil", description: "Aplicación para productores y compradores con escaneo QR de lotes." },
		],
		amendments: [],
	},
]

if (import.meta.main) {
	const sql = createPgPool()
	await runMigrations(sql)
	for (const p of CANONICAL_SEED_PROJECTS) {
		await upsertProject(sql, { pid: p.pid, name: p.name, client: p.client, description: p.description })
		for (const n of p.nodes) {
			await upsertNode(sql, { pid: p.pid, nid: n.nid, title: n.title, description: n.description, evidenceURIs: [] })
		}
		for (const a of p.amendments) {
			await upsertAmendment(sql, { pid: p.pid, aid: a.aid, title: a.title, rationale: a.rationale })
		}
	}
	await sql.close()
	console.log(`[adenda-seed] seeded ${CANONICAL_SEED_PROJECTS.length} demo projects`)
}
