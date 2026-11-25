export interface FranjaHorarioGuia {
  dia?: number; // 0 = Domingo, 1 = Lunes, 2 = Martes, 3 = Miércoles, 4 = Jueves, 5 = Viernes, 6 = Sábado
  dia_semana?: number;
  apertura?: string; // "HH:MM", ej. "08:00"
  hora_apertura?: string;
  cierre?: string; // "HH:MM", ej. "20:00"
  hora_cierre?: string;
}

export interface GuiaConHorarios {
  es_24hs?: boolean | string | null;
  horarios?: string | null;
  franjas_horarias?: FranjaHorarioGuia[] | string | null;
}

export interface FranjaNormalizada {
  dia: number;
  apertura: string;
  cierre: string;
}

export const TODOS_LOS_DIAS = [0, 1, 2, 3, 4, 5, 6];

const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function horaAMinutos(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function resolverDia(f: FranjaHorarioGuia): number | null {
  const raw = f.dia !== undefined ? f.dia : f.dia_semana;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : null;
}

function resolverApertura(f: FranjaHorarioGuia): string {
  return String(f.apertura ?? f.hora_apertura ?? '').trim();
}

function resolverCierre(f: FranjaHorarioGuia): string {
  return String(f.cierre ?? f.hora_cierre ?? '').trim();
}

export function es24hsFlag(valor: unknown): boolean {
  if (valor === true) return true;
  if (typeof valor === 'string' && valor.trim().toLowerCase() === 'true') return true;
  return false;
}

export function crearFranjas24hsTodosLosDias(): FranjaNormalizada[] {
  return TODOS_LOS_DIAS.map((dia) => ({
    dia,
    apertura: '00:00',
    cierre: '23:59',
  }));
}

export function tieneFranjas24hsTodosLosDias(
  franjas: FranjaHorarioGuia[] | string | null | undefined
): boolean {
  const normalizadas = extraerFranjasValidas(franjas);
  if (normalizadas.length === 0) return false;

  return TODOS_LOS_DIAS.every((dia) =>
    normalizadas.some(
      (f) =>
        f.dia === dia &&
        f.apertura === '00:00' &&
        (f.cierre === '23:59' || f.cierre === '00:00')
    )
  );
}

function extraerFranjasValidas(
  rawFranjas: FranjaHorarioGuia[] | string | null | undefined
): FranjaNormalizada[] {
  let parsed: unknown = rawFranjas;

  if (typeof rawFranjas === 'string') {
    const trimmed = rawFranjas.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) return [];

  const resultado: FranjaNormalizada[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const f = item as FranjaHorarioGuia;
    const dia = resolverDia(f);
    const aperturaRaw = resolverApertura(f);
    const cierreRaw = resolverCierre(f);
    if (dia === null) continue;
    if (horaAMinutos(aperturaRaw) === null || horaAMinutos(cierreRaw) === null) continue;

    resultado.push({
      dia,
      apertura: aperturaRaw.slice(0, 5).padStart(5, '0'),
      cierre: cierreRaw.slice(0, 5).padStart(5, '0'),
    });
  }

  return resultado;
}

export function obtenerContextoArgentina(ahora: Date = new Date()): {
  diaSemana: number;
  minutosActuales: number;
} {
  const fechaArg = new Date(
    ahora.toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' })
  );
  return {
    diaSemana: fechaArg.getDay(),
    minutosActuales: fechaArg.getHours() * 60 + fechaArg.getMinutes(),
  };
}

function franjaCubreMinutos(
  aperturaStr: string,
  cierreStr: string,
  minutosActuales: number
): boolean {
  const ap = horaAMinutos(aperturaStr);
  const ci = horaAMinutos(cierreStr);
  if (ap === null || ci === null) return false;

  if (ap === ci) return true;
  if (ci > ap) {
    return minutosActuales >= ap && minutosActuales <= ci;
  }
  // Cruza medianoche (ej. 20:00 a 02:00)
  return minutosActuales >= ap || minutosActuales <= ci;
}

export function estaAbiertoGuiaAhora(
  item: GuiaConHorarios,
  ahora: Date = new Date()
): boolean {
  if (es24hsFlag(item.es_24hs)) return true;

  const franjas = extraerFranjasValidas(item.franjas_horarias);
  if (franjas.length === 0) return false;

  const { diaSemana, minutosActuales } = obtenerContextoArgentina(ahora);
  const diaAnterior = (diaSemana + 6) % 7;

  const abiertoHoy = franjas.some(
    (f) => f.dia === diaSemana && franjaCubreMinutos(f.apertura, f.cierre, minutosActuales)
  );
  if (abiertoHoy) return true;

  const abiertoDesdeAyer = franjas.some((f) => {
    if (f.dia !== diaAnterior) return false;
    const ap = horaAMinutos(f.apertura);
    const ci = horaAMinutos(f.cierre);
    if (ap === null || ci === null || ci >= ap) return false;
    return minutosActuales <= ci;
  });

  return abiertoDesdeAyer;
}

export function formatearFranjasLegibles(
  franjas: FranjaHorarioGuia[] | string | null | undefined,
  es24hs?: boolean | string | null
): string {
  if (es24hsFlag(es24hs)) return 'Atención las 24 hs';

  const validas = extraerFranjasValidas(franjas);
  if (validas.length === 0) return '';

  const porDia = new Map<number, string[]>();
  for (const f of validas) {
    const rango = `${f.apertura} a ${f.cierre}`;
    const lista = porDia.get(f.dia) ?? [];
    if (!lista.includes(rango)) lista.push(rango);
    porDia.set(f.dia, lista);
  }

  const entradas = Array.from(porDia.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([dia, rangos]) => ({ dia, clave: rangos.join(' / ') }));

  const grupos: { inicio: number; fin: number; clave: string }[] = [];
  for (const e of entradas) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.clave === e.clave && ultimo.fin + 1 === e.dia) {
      ultimo.fin = e.dia;
    } else {
      grupos.push({ inicio: e.dia, fin: e.dia, clave: e.clave });
    }
  }

  return grupos
    .map((g) => {
      const etiquetaDias =
        g.inicio === g.fin
          ? DIAS_CORTOS[g.inicio]
          : `${DIAS_CORTOS[g.inicio]} a ${DIAS_CORTOS[g.fin]}`;
      return `${etiquetaDias}: ${g.clave}`;
    })
    .join(' · ');
}