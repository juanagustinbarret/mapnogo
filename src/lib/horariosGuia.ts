export interface FranjaHorarioGuia {
  dia: number; // 0 = Domingo, 1 = Lunes, 2 = Martes, 3 = Miércoles, 4 = Jueves, 5 = Viernes, 6 = Sábado
  apertura: string; // "HH:MM", ej. "08:00"
  cierre: string; // "HH:MM", ej. "20:00"
}

export interface GuiaConHorarios {
  es_24hs?: boolean | string | null;
  horarios?: string | null;
  franjas_horarias?: FranjaHorarioGuia[] | null;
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

export function es24hsFlag(valor: unknown): boolean {
  if (valor === true) return true;
  if (typeof valor === 'string' && valor.trim().toLowerCase() === 'true') return true;
  return false;
}

export function crearFranjas24hsTodosLosDias(): FranjaHorarioGuia[] {
  return TODOS_LOS_DIAS.map((dia) => ({
    dia,
    apertura: '00:00',
    cierre: '23:59',
  }));
}

export function tieneFranjas24hsTodosLosDias(
  franjas: FranjaHorarioGuia[] | null | undefined
): boolean {
  if (!Array.isArray(franjas)) return false;
  return TODOS_LOS_DIAS.every((dia) =>
    franjas.some(
      (f) =>
        Number(f.dia) === dia &&
        f.apertura.slice(0, 5) === '00:00' &&
        (f.cierre.slice(0, 5) === '23:59' || f.cierre.slice(0, 5) === '00:00')
    )
  );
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

  const franjas = Array.isArray(item.franjas_horarias) ? item.franjas_horarias : [];
  if (franjas.length === 0) return false;

  const { diaSemana, minutosActuales } = obtenerContextoArgentina(ahora);
  const diaAnterior = (diaSemana + 6) % 7;

  const abiertoHoy = franjas.some(
    (f) =>
      Number(f.dia) === diaSemana &&
      franjaCubreMinutos(f.apertura, f.cierre, minutosActuales)
  );
  if (abiertoHoy) return true;

  const abiertoDesdeAyer = franjas.some((f) => {
    if (Number(f.dia) !== diaAnterior) return false;
    const ap = horaAMinutos(f.apertura);
    const ci = horaAMinutos(f.cierre);
    if (ap === null || ci === null || ci >= ap) return false;
    return minutosActuales <= ci;
  });

  return abiertoDesdeAyer;
}

export function formatearFranjasLegibles(
  franjas: FranjaHorarioGuia[] | null | undefined,
  es24hs?: boolean | string | null
): string {
  if (es24hsFlag(es24hs)) return 'Atención las 24 hs';
  if (!Array.isArray(franjas) || franjas.length === 0) return '';

  const validas = franjas.filter(
    (f) => horaAMinutos(f.apertura) !== null && horaAMinutos(f.cierre) !== null
  );
  if (validas.length === 0) return '';

  const porDia = new Map<number, string[]>();
  for (const f of validas) {
    const d = Number(f.dia);
    const rango = `${f.apertura.slice(0, 5)} a ${f.cierre.slice(0, 5)}`;
    const lista = porDia.get(d) ?? [];
    if (!lista.includes(rango)) lista.push(rango);
    porDia.set(d, lista);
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