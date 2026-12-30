/**
 * Parámetros 2026 del sitio, leídos una sola vez de `data/params-2026.json` (RECETTE §4), e IPC de la
 * electricidad (INE), que decide las rebajas fiscales de noviembre y diciembre. Archivo ligero: lo
 * importan también las calculadoras del navegador. Los precios diarios están en `datos.ts`.
 */
import raw from '../../data/params-2026.json';
import ipcRaw from '../../data/ipc-electricidad.json';

export interface Source { url: string; label: { es: string; en: string } }
/** Fecha de hoy en Madrid (AAAA-MM-DD): decide qué año regulado se aplica por defecto. */
const HOY_MADRID = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
const V27 = raw.valores_2027;
/** Desde el 1 de enero de 2027, año, peajes y cargos son los de 2027 (BOE del 29/12/2026); el resto no cambia. */
export const P: typeof raw = HOY_MADRID >= V27.desde ? { ...raw, year: V27.year, peajes: V27.peajes, cargos: V27.cargos } : raw;
export type Params = typeof P;
/** Peajes y cargos de cada año, para comparar y para facturar los días de cada uno. */
export const REGULADOS = { 2026: { peajes: raw.peajes, cargos: raw.cargos }, 2027: { peajes: V27.peajes, cargos: V27.cargos } };
export type SourceKey = keyof typeof raw.sources;
export const YEAR_PARAMS = P.year;
export const IPC: Array<{ mes: string; variacion: number }> = (ipcRaw as { meses: Array<{ mes: string; variacion: number }> }).meses;

/** Un día de PVPC: término de energía (€/MWh, sin impuestos), su parte de peajes y cargos,
 *  las mismas dos series para Ceuta y Melilla (columnas CYM y TEUCYM), perfil de consumo 2.0TD (COF2TD)
 *  y, solo en los días de cambio de hora, horas de inicio. */
export interface DiaPVPC { p: number[]; t: number[]; pcm?: number[]; tcm?: number[]; c?: number[]; h?: number[] }
