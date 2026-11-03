export type Role = 'administrador' | 'tecnico' | 'productor';
export interface User {
  id: string;
  nombre: string;
  email: string;
  rol: Role;
  activo: boolean;
  finca_ids: string[];
  version: number;
}
export interface Session {
  usuario: User;
  csrf_token: string;
}
export interface Farm {
  id: string;
  codigo: string;
  nombre: string;
  ubicacion: string;
  descripcion?: string;
  activo: boolean;
  version: number;
}
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}
export interface FollowupCase {
  id: string;
  parcela_id: string;
  planta_codigo: string;
  mazorca_codigo: string;
  descripcion: string;
  estado: string;
  version: number;
  responsable_id: string | null;
  observacion_inicial_id: string;
  creado_en: string;
  proxima_revision: string | null;
  motivo_cierre: string | null;
  revisiones?: Review[];
  revisiones_total?: number;
  proyeccion_pendiente?: boolean;
}
export interface Review {
  id: string;
  fecha: string;
  autor: { id: string; nombre: string };
  valoracion: string;
  observacion_id: string;
  notas: string;
  estado: string;
  proxima_revision: string | null;
  motivo_cierre: string;
  analisis: { estado: string; categoria: string | null; modelo_version: string | null };
}
export interface Evidence {
  id: string;
  fecha: string;
  notas: string;
  imagen_url: string;
}
export interface AuditEvent {
  id: string;
  fecha: string;
  actor_nombre: string;
  accion: string;
  coleccion: string;
  entidad_id: string;
  campos: string[];
}
export interface Dashboard {
  periodo: { desde: string; hasta: string; zona: string };
  observaciones: number;
  analisis_pendientes: number;
  casos_en_periodo: number;
  casos_abiertos_actuales: number;
  revisiones_vencidas_actuales: number;
  por_dia: { fecha: string; total: number }[];
  por_parcela: { parcela_id: string; total: number }[];
  nota: string;
}
