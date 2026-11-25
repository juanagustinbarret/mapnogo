import type { HorarioAtencion } from '@/types/database.types';
import { estadoDeliveryEn, minutosHastaElFin, momentoArgentina, type RangoDelivery } from '@/lib/delivery';

export interface StatusHorarioResult {
  estado: 'abierto' | 'cierra_pronto' | 'cerrado' | 'no_informado';
  mensaje: string;
}

const MINUTOS_CIERRA_PRONTO = 30;

function esRango24Hs(apertura: string, cierre: string): boolean {
  const a = String(apertura ?? '').slice(0, 5).trim();
  const c = String(cierre ?? '').slice(0, 5).trim();

  if (!a || !c) return false;

  // 00:00 a 00:00, 00:00 a 23:59 o 00:00 a 24:00
  if (a === '00:00' && (c === '00:00' || c === '23:59' || c === '24:00')) {
    return true;
  }

  return false;
}

/**
 * Detecta si un comercio o ítem atiende las 24 horas (por horarios cargados
 * o por texto/flags de 24 hs).
 */
export function esHorario24Hs(
  horarios?: HorarioAtencion[] | null,
  extra?: {
    es_24hs?: boolean | null;
    horario_texto?: string | null;
    descripcion_corta?: string | null;
    servicios?: string[] | null;
  }
): boolean {
  if (extra?.es_24hs === true) return true;

  if (Array.isArray(horarios) && horarios.length > 0) {
    const activos = horarios.filter((h) => h && h.activo);
    if (activos.some((h) => esRango24Hs(h.hora_apertura, h.hora_cierre))) {
      return true;
    }

    // Si tiene turnos activos todos los días (0..6) cubriendo 00:00 a 23:59/00:00
    const diasCubiertos = new Set<number>();
    for (const h of activos) {
      if (esRango24Hs(h.hora_apertura, h.hora_cierre)) {
        diasCubiertos.add(Number(h.dia_semana));
      }
    }
    if (diasCubiertos.size >= 7) return true;
  }

  const textoCombinado = [
    extra?.horario_texto ?? '',
    extra?.descripcion_corta ?? '',
    ...(Array.isArray(extra?.servicios) ? extra.servicios : []),
  ]
    .join(' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!textoCombinado.trim()) return false;

  return /\b24\s*hs\b|\b24\s*h\b|\b24\s*horas\b|\b24hs\b|00:00\s*[-–aA]\s*(24:00|23:59|00:00)/.test(
    textoCombinado
  );
}

/**
 * ¿Está abierto el comercio? Siempre en hora de Argentina.
 *
 * Usa las mismas reglas que el delivery (src/lib/delivery.ts): apertura
 * inclusiva, cierre exclusivo, y un turno que cruza la medianoche pertenece
 * al día en que empieza. Antes un turno del lunes 20:00–02:00 no contaba el
 * martes a la 01:00 (decía "Cerrado hoy" si el martes no tenía turnos) y un
 * turno de 00:00 a 00:00 (24 hs) nunca figuraba abierto.
 */
export const evaluarEstadoHorario = (
  horarios: HorarioAtencion[],
  nowDate: Date = new Date()
): StatusHorarioResult => {
  if (!horarios || horarios.length === 0) {
    return { estado: 'no_informado', mensaje: 'Horario no informado' };
  }

  const momento = momentoArgentina(nowDate);
  const turnos: RangoDelivery[] = horarios
    .filter((h) => h.activo && h.hora_apertura && h.hora_cierre)
    .map((h) => ({ dia_semana: Number(h.dia_semana), hora_inicio: h.hora_apertura, hora_fin: h.hora_cierre }));

  const estado = estadoDeliveryEn(turnos, momento);

  if (estado.estado === 'activo') {
    if (estado.hasta === null) return { estado: 'abierto', mensaje: 'Abierto las 24 hs' };
    const faltan = minutosHastaElFin(turnos, momento) ?? Infinity;
    if (faltan <= MINUTOS_CIERRA_PRONTO) {
      return { estado: 'cierra_pronto', mensaje: `Cierra pronto (${faltan} min)` };
    }
    return { estado: 'abierto', mensaje: `Abierto hasta las ${estado.hasta}` };
  }

  const tieneTurnosHoy = turnos.some((t) => t.dia_semana === momento.dia);
  if (!tieneTurnosHoy) return { estado: 'cerrado', mensaje: 'Cerrado hoy' };
  return { estado: 'cerrado', mensaje: 'Cerrado en este momento' };
};

/** "Abierto Ahora" incluye a los que cierran pronto. */
export const estaAbierto = (estado: StatusHorarioResult) => estado.estado === 'abierto' || estado.estado === 'cierra_pronto';