import type {
	AmendmentMeta,
	NodeMeta,
	ProjectMeta,
} from "./interfaces"

export const PROJECT_META_FIELD_LABELS: Record<keyof ProjectMeta, string> = {
	pid: "ID de proyecto",
	name: "Nombre",
	client: "Cliente",
	description: "Descripción",
	metaHash: "Hash de metadatos",
	createdAt: "Creado",
	updatedAt: "Actualizado",
}

export const NODE_META_FIELD_LABELS: Record<keyof NodeMeta, string> = {
	pid: "ID de proyecto",
	nid: "ID de nodo",
	title: "Título",
	description: "Descripción",
	evidenceURIs: "Evidencias",
	metaHash: "Hash de metadatos",
}

export const AMENDMENT_META_FIELD_LABELS: Record<keyof AmendmentMeta, string> =
	{
		pid: "ID de proyecto",
		aid: "ID de adenda",
		title: "Título",
		rationale: "Justificación",
		metaHash: "Hash de metadatos",
		createdAt: "Creado",
	}
