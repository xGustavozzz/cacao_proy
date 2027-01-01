/**
 * Contratos del geovisor. Espejo de `specs/015-geovisor/contrato-api.md`.
 *
 * Los `| null` de `IncidenciaParcela` no son laxitud: el servidor devuelve
 * `null` —nunca 0— cuando una parcela no tiene ninguna observación clasificada,
 * y el tipo obliga a tratar ese caso aparte en vez de pintarlo de verde.
 */

export type GeoPosition = [number, number];

export interface PointGeometry {
  type: 'Point';
  coordinates: GeoPosition;
}

export interface PolygonGeometry {
  type: 'Polygon';
  coordinates: GeoPosition[][];
}

export interface MultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: GeoPosition[][][];
}

export type AreaGeometry = PolygonGeometry | MultiPolygonGeometry;
export type Geometry = PointGeometry | AreaGeometry;

export type GeometryOrigin = 'dibujo' | 'importacion' | 'semilla';

export interface GeoProperties {
  id: string;
  tipo: 'finca' | 'parcela';
  codigo: string | null;
  nombre: string | null;
  ubicacion: string;
  area_ha: number | null;
  origen: GeometryOrigin | null;
  activo: boolean;
  version: number;
  finca_id?: string;
}

export interface GeoFeature {
  type: 'Feature';
  id: string;
  geometry: Geometry;
  properties: GeoProperties;
}

export interface GeoFeatureCollection {
  type: 'FeatureCollection';
  features: GeoFeature[];
}

export interface ParcelaSinGeometria {
  id: string;
  codigo: string | null;
  nombre: string | null;
  ubicacion: string;
  finca_id: string | null;
  /** Necesaria para delimitarla sin chocar con el bloqueo optimista. */
  version: number;
}

/** Finca sin contorno: las fincas no tienen `finca_id`. */
export interface FincaSinGeometria {
  id: string;
  codigo: string | null;
  nombre: string | null;
  ubicacion: string;
  version: number;
}

/** `[oeste, sur, este, norte]`, calculado en servidor. */
export type BoundingBox = [number, number, number, number];

export interface Territorio {
  fincas: GeoFeatureCollection;
  parcelas: GeoFeatureCollection;
  sin_geometria: ParcelaSinGeometria[];
  /** Fincas registradas sin contorno; el backend siempre las incluye. */
  fincas_sin_geometria: FincaSinGeometria[];
  bbox: BoundingBox | null;
}

export type NivelIncidencia = 'bajo' | 'medio' | 'alto' | 'critico';

/** El servidor devuelve un corte por debajo de cada nivel salvo `critico` (franja abierta). */
export type CorteIncidencia = Exclude<NivelIncidencia, 'critico'>;

export interface IncidenciaParcela {
  parcela_id: string;
  observaciones: number;
  clasificadas: number;
  pendientes: number;
  sintomaticas: number;
  /** `null` si `clasificadas === 0`. Nunca interpretar como 0. */
  prevalencia: number | null;
  /** Índice de la coropleta ∈ [0, 1]. `null` si `clasificadas === 0`. */
  severidad: number | null;
  nivel: NivelIncidencia | null;
  por_categoria: Record<string, number>;
}

export interface Incidencia {
  periodo: { desde: string; hasta: string; zona: string };
  parcelas: IncidenciaParcela[];
  cortes: Record<CorteIncidencia, number>;
  nota: string;
}

export interface GeometriaGuardada {
  id: string;
  version: number;
  geometria: Geometry | null;
  area_ha: number | null;
  centroide: PointGeometry | null;
}

export interface ResultadoImportacion {
  indice: number;
  valida: boolean;
  error: string | null;
  tipo?: Geometry['type'];
  area_ha?: number | null;
  centroide?: PointGeometry;
  geometria?: Geometry;
}

export interface PrevisualizacionImportacion {
  total: number;
  validas: number;
  resultados: ResultadoImportacion[];
}

/** Qué capas están encendidas. Se guarda en `localStorage`. */
export interface LayerFlags {
  fincas: boolean;
  parcelas: boolean;
  incidencia: boolean;
  observaciones: boolean;
}

export type BaseLayer = 'mapa' | 'satelite';
