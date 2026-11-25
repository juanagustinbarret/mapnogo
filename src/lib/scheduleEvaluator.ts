import type { HorarioAtencion } from '@/types/database.types';

export interface StatusHorarioResult {
  estado: 'abierto' | 'cierra_pronto' | 'cerrado' | 'no_informado';
  mensaje: string;
}

const MINUTOS_CIERRA_PRONTO = 30;
const ZONA_HORARIA_AR = 'America/Argentina/Buenos_Aires';

function normalizarHoraAMinutos(hora: string, esCierre = false): number | null {
  const limpia = String(hora ?? '').trim();
  if (!limpia) return null;

  const partes = limpia.split(':');
  if (partes.length < 2) return null;

  const hh = Number(partes[0]);
  const mm = Number(partes[1]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;

  if (hh === 24 && mm === 0) return esCierre ? 24 * 60 : 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;

  return hh * 60 + mm;
}

function formatearHoraCorta(hora: string): string {
  const limpia = String(hora ?? '').trim();
  const partes = limpia.split(':');
  if (partes.length < 2) return limpia;
  const hh = partes[0].padStart(2, '0');
  const mm = partes[1].padStart(2, '0');
  return `${hh}:${mm}`;
}

function obtenerMomentoArgentina(nowDate: Date): { diaSemana: number; minutos: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_HORARIA_AR,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(nowDate);
  const weekdayMap: Record<string, number> = {
    Mon: 0,
    Tue: 1,
    Wed: 2,
    Thu: 3,
    Fri: 4,
    Sat: 5,
    Sun: 6,
  };

  const wdPart = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourPart = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minutePart = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');

  const horaAjustada = hourPart === 24 ? 0 : hourPart;

  return {
    diaSemana: weekdayMap[wdPart] ?? 0,
    minutos: horaAjustada * 60 + minutePart,
  };
}

function esRango24Hs(apertura: string, cierre: string): boolean {
  const a = formatearHoraCorta(apertura);
  const c = formatearHoraCorta(cierre);
  if (!a || !c) return false;
  return a === '00:00' && (c === '00:00' || c === '23:59' || c === '24:00');
}

/**
 * Detecta si un comercio o ítem atiende las 24 horas.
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
    const activos = horarios.filter((h) => h && Boolean(h.activo));
    if (activos.some((h) => esRango24Hs(h.hora_apertura, h.hora_cierre))) {
      return true;
    }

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
 * Evalúa si el comercio está abierto en hora de Argentina (America/Argentina/Buenos_Aires).
 * Soporta turnos normales, turnos que cruzan la medianoche y horarios de 24 hs.
 */
export const evaluarEstadoHorario = (
  horarios: HorarioAtencion[],
  nowDate: Date = new Date()
): StatusHorarioResult => {
  if (!Array.isArray(horarios) || horarios.length === 0) {
    return { estado: 'no_informado', mensaje: 'Horario no informado' };
  }

  const activos = horarios.filter((h) => h && Boolean(h.activo));
  if (activos.length === 0) {
    return { estado: 'cerrado', mensaje: 'Cerrado' };
  }

  const { diaSemana, minutos: ahoraMin } = obtenerMomentoArgentina(nowDate);
  const diaAyer = (diaSemana + 6) % 7;

  for (const h of activos) {
    const diaTurno = Number(h.dia_semana);
    const aperturaMin = normalizarHoraAMinutos(h.hora_apertura, false);
    const cierreMin = normalizarHoraAMinutos(h.hora_cierre, true);

    if (aperturaMin === null || cierreMin === null) continue;

    // 24 hs continuas
    if (esRango24Hs(h.hora_apertura, h.hora_cierre) && diaTurno === diaSemana) {
      return { estado: 'abierto', mensaje: 'Abierto las 24 hs' };
    }

    const cruzaMedianoche = Boolean(h.cruza_medianoche) || cierreMin <= aperturaMin;

    // Turno iniciado hoy
    if (diaTurno === diaSemana) {
      if (!cruzaMedianoche) {
        if (ahoraMin >= aperturaMin && ahoraMin < cierreMin) {
          const faltan = cierreMin - ahoraMin;
          if (faltan <= MINUTOS_CIERRA_PRONTO) {
            return { estado: 'cierra_pronto', mensaje: `Cierra pronto (${faltan} min)` };
          }
          return {
            estado: 'abierto',
            mensaje: `Abierto hasta las ${formatearHoraCorta(h.hora_cierre)}`,
          };
        }
      } else {
        // Desde aperturaMin hasta el final del día (24:00)
        if (ahoraMin >= aperturaMin) {
          return {
            estado: 'abierto',
            mensaje: `Abierto hasta las ${formatearHoraCorta(h.hora_cierre)}`,
          };
        }
      }
    }

    // Remanente de un turno iniciado ayer que cruza medianoche
    if (diaTurno === diaAyer && cruzaMedianoche && ahoraMin < cierreMin) {
      const faltan = cierreMin - ahoraMin;
      if (faltan <= MINUTOS_CIERRA_PRONTO) {
        return { estado: 'cierra_pronto', mensaje: `Cierra pronto (${faltan} min)` };
      }
      return {
        estado: 'abierto',
        mensaje: `Abierto hasta las ${formatearHoraCorta(h.hora_cierre)}`,
      };
    }
  }

  const tieneTurnosHoy = activos.some((h) => Number(h.dia_semana) === diaSemana);
  if (!tieneTurnosHoy) {
    return { estado: 'cerrado', mensaje: 'Cerrado hoy' };
  }

  return { estado: 'cerrado', mensaje: 'Cerrado en este momento' };
};

/** "Abierto Ahora" incluye a los que cierran pronto. */
export const estaAbierto = (estado: StatusHorarioResult) =>
  estado.estado === 'abierto' || estado.estado === 'cierra_pronto';