import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Comercio, Oficio } from '@/types/database.types';
import { COLUMNAS_LISTADO_COMERCIO } from '@/lib/columnasPublicas';
import { hoyArgentina } from '@/lib/fechasArgentina';
import { buildWhatsAppUrl, normalizeWhatsAppNumber } from '@/lib/whatsapp';
import {
  Siren,
  Phone,
  MessageCircle,
  HeartPulse,
  Wrench,
  Store,
  Flame,
  MapPin,
  ArrowRight,
  Clock,
  Navigation,
  ShieldAlert,
  Search,
  Filter,
  X,
} from 'lucide-react';

interface GuiaUtilUrgenciaItem {
  id: string;
  nombre: string;
  categoria: string;
  telefono: string;
  whatsapp?: string | null;
  direccion: string;
  urgencia: boolean;
  es_24hs?: boolean;
  horarios?: string | null;
  orden: number;
  latitud?: number | null;
  longitud?: number | null;
}

interface OpcionFiltroUrgencia {
  id: string;
  label: string;
  count: number;
  grupo: 'General' | 'Guía Útil' | 'Oficios 24hs' | 'Comercios de Guardia';
}

export const UrgenciasPage: React.FC = () => {
  const [farmaciaTurno, setFarmaciaTurno] = useState<Comercio | null>(null);
  const [guiaItems24hs, setGuiaItems24hs] = useState<GuiaUtilUrgenciaItem[]>([]);
  const [oficios24hs, setOficios24hs] = useState<Oficio[]>([]);
  const [comerciosGuardia, setComerciosGuardia] = useState<Comercio[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<string>('todos');
  const [busqueda, setBusqueda] = useState('');

  useEffect(() => {
    const cargarGuardias = async () => {
      setLoading(true);
      const fechaHoy = hoyArgentina();

      const [turnoRes, guiaRes, oficiosRes, comerciosRes] = await Promise.all([
        supabase
          .from('farmacias_turno')
          .select(`comercio_id, comercio:comercios(${COLUMNAS_LISTADO_COMERCIO}, rubro:rubros(*))` as '*')
          .eq('fecha', fechaHoy)
          .maybeSingle(),
        supabase
          .from('guia_util')
          .select('*')
          .or('urgencia.eq.true,es_24hs.eq.true')
          .order('urgencia', { ascending: false })
          .order('orden', { ascending: true })
          .order('nombre', { ascending: true }),
        supabase
          .from('oficios')
          .select('*')
          .eq('aprobado', true)
          .eq('habilitado_admin', true)
          .eq('urgencias_24hs', true)
          .order('nombre', { ascending: true }),
        supabase
          .from('comercios')
          .select(`${COLUMNAS_LISTADO_COMERCIO}, rubro:rubros(*)` as '*')
          .eq('aprobado', true)
          .eq('habilitado_admin', true),
      ]);

      if (turnoRes.data?.comercio) {
        setFarmaciaTurno(turnoRes.data.comercio as unknown as Comercio);
      }
      if (guiaRes.data) {
        setGuiaItems24hs(guiaRes.data as GuiaUtilUrgenciaItem[]);
      }
      if (oficiosRes.data) {
        setOficios24hs(oficiosRes.data as Oficio[]);
      }
      if (comerciosRes.data) {
        const lista = (comerciosRes.data as unknown as Comercio[]).filter((c) => {
          const r = (c.rubro?.nombre || '').toLowerCase();
          const d = (c.descripcion_corta || '').toLowerCase();
          const srvs = (c.servicios || []).map((s) => s.toLowerCase());
          return (
            srvs.some(
              (s) =>
                s.includes('24') ||
                s.includes('guardia') ||
                s.includes('urgencia') ||
                s.includes('grúa') ||
                s.includes('auxilio') ||
                s.includes('cerraj') ||
                s.includes('nafta') ||
                s.includes('combustible')
            ) ||
            d.includes('24 hs') ||
            d.includes('24hs') ||
            d.includes('guardia') ||
            r.includes('remis') ||
            r.includes('veterinar') ||
            r.includes('gomería') ||
            r.includes('estación') ||
            r.includes('estacion')
          );
        });
        setComerciosGuardia(lista);
      }

      setLoading(false);
    };

    void cargarGuardias();
  }, []);

  const wpFarmacia = normalizeWhatsAppNumber(farmaciaTurno?.whatsapp ?? '');
  const qLower = busqueda.trim().toLowerCase();

  const emergenciasPublicas = useMemo(
    () => guiaItems24hs.filter((item) => item.urgencia || item.categoria === 'Emergencias'),
    [guiaItems24hs]
  );

  const lugaresGuia24hsTodos = useMemo(
    () => guiaItems24hs.filter((item) => Boolean(item.es_24hs)),
    [guiaItems24hs]
  );

  // Construye las opciones agrupadas para el <select>
  const opcionesFiltro = useMemo(() => {
    const lista: OpcionFiltroUrgencia[] = [];

    const totalGlobal =
      (farmaciaTurno ? 1 : 0) +
      emergenciasPublicas.length +
      lugaresGuia24hsTodos.filter((g) => !emergenciasPublicas.some((e) => e.id === g.id)).length +
      oficios24hs.length +
      comerciosGuardia.length;

    lista.push({
      id: 'todos',
      label: 'Todos los servicios 24hs',
      count: totalGlobal,
      grupo: 'General',
    });

    if (farmaciaTurno) {
      lista.push({
        id: 'farmacia',
        label: 'Farmacia de Turno Hoy',
        count: 1,
        grupo: 'General',
      });
    }

    if (emergenciasPublicas.length > 0) {
      lista.push({
        id: 'emergencias',
        label: 'Emergencias Públicas',
        count: emergenciasPublicas.length,
        grupo: 'General',
      });
    }

    const categoriasGuia = Array.from(
      new Set(lugaresGuia24hsTodos.map((i) => i.categoria).filter(Boolean))
    );
    categoriasGuia.forEach((cat) => {
      const count = lugaresGuia24hsTodos.filter((i) => i.categoria === cat).length;
      if (count > 0) {
        lista.push({
          id: `guia_cat:${cat}`,
          label: cat,
          count,
          grupo: 'Guía Útil',
        });
      }
    });

    if (oficios24hs.length > 0) {
      lista.push({
        id: 'oficios_todos',
        label: 'Todos los técnicos y oficios 24hs',
        count: oficios24hs.length,
        grupo: 'Oficios 24hs',
      });

      const rubrosOficios = Array.from(
        new Set(oficios24hs.map((o) => o.oficio_rubro).filter(Boolean))
      );
      rubrosOficios.forEach((rubroOficio) => {
        const count = oficios24hs.filter((o) => o.oficio_rubro === rubroOficio).length;
        if (count > 0) {
          lista.push({
            id: `oficio_rubro:${rubroOficio}`,
            label: rubroOficio,
            count,
            grupo: 'Oficios 24hs',
          });
        }
      });
    }

    if (comerciosGuardia.length > 0) {
      lista.push({
        id: 'comercios_todos',
        label: 'Todos los comercios de guardia',
        count: comerciosGuardia.length,
        grupo: 'Comercios de Guardia',
      });

      const rubrosComercios = Array.from(
        new Set(comerciosGuardia.map((c) => c.rubro?.nombre).filter((n): n is string => Boolean(n)))
      );
      rubrosComercios.forEach((rubroCom) => {
        const count = comerciosGuardia.filter((c) => c.rubro?.nombre === rubroCom).length;
        if (count > 0) {
          lista.push({
            id: `comercio_rubro:${rubroCom}`,
            label: rubroCom,
            count,
            grupo: 'Comercios de Guardia',
          });
        }
      });
    }

    return lista;
  }, [farmaciaTurno, emergenciasPublicas, lugaresGuia24hsTodos, oficios24hs, comerciosGuardia]);

  const gruposFiltro = useMemo(() => {
    const ordenGrupos: OpcionFiltroUrgencia['grupo'][] = [
      'General',
      'Guía Útil',
      'Oficios 24hs',
      'Comercios de Guardia',
    ];
    return ordenGrupos
      .map((grupo) => ({
        grupo,
        opciones: opcionesFiltro.filter((o) => o.grupo === grupo),
      }))
      .filter((g) => g.opciones.length > 0);
  }, [opcionesFiltro]);

  // Aplicación de filtro activo + búsqueda de texto
  const mostrarFarmacia =
    Boolean(farmaciaTurno) &&
    (filtro === 'todos' || filtro === 'farmacia') &&
    (!qLower ||
      farmaciaTurno!.nombre.toLowerCase().includes(qLower) ||
      (farmaciaTurno!.direccion || '').toLowerCase().includes(qLower));

  const emergenciasFiltradas = useMemo(() => {
    if (filtro !== 'todos' && filtro !== 'emergencias') return [];
    if (!qLower) return emergenciasPublicas;
    return emergenciasPublicas.filter(
      (i) =>
        i.nombre.toLowerCase().includes(qLower) ||
        i.categoria.toLowerCase().includes(qLower) ||
        i.direccion.toLowerCase().includes(qLower) ||
        i.telefono.toLowerCase().includes(qLower)
    );
  }, [emergenciasPublicas, filtro, qLower]);

  const lugaresGuiaFiltrados = useMemo(() => {
    if (filtro !== 'todos' && !filtro.startsWith('guia_cat:')) return [];
    const catBuscada = filtro.startsWith('guia_cat:') ? filtro.replace('guia_cat:', '') : null;

    return lugaresGuia24hsTodos.filter((item) => {
      if (catBuscada && item.categoria !== catBuscada) return false;
      if (
        qLower &&
        !item.nombre.toLowerCase().includes(qLower) &&
        !item.categoria.toLowerCase().includes(qLower) &&
        !item.direccion.toLowerCase().includes(qLower) &&
        !(item.telefono || '').toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });
  }, [lugaresGuia24hsTodos, filtro, qLower]);

  const oficiosFiltrados = useMemo(() => {
    if (filtro !== 'todos' && filtro !== 'oficios_todos' && !filtro.startsWith('oficio_rubro:')) {
      return [];
    }
    const rubroBuscado = filtro.startsWith('oficio_rubro:')
      ? filtro.replace('oficio_rubro:', '')
      : null;

    return oficios24hs.filter((o) => {
      if (rubroBuscado && o.oficio_rubro !== rubroBuscado) return false;
      if (
        qLower &&
        !o.nombre.toLowerCase().includes(qLower) &&
        !o.oficio_rubro.toLowerCase().includes(qLower) &&
        !(o.descripcion_corta || '').toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });
  }, [oficios24hs, filtro, qLower]);

  const comerciosFiltrados = useMemo(() => {
    if (
      filtro !== 'todos' &&
      filtro !== 'comercios_todos' &&
      !filtro.startsWith('comercio_rubro:')
    ) {
      return [];
    }
    const rubroBuscado = filtro.startsWith('comercio_rubro:')
      ? filtro.replace('comercio_rubro:', '')
      : null;

    return comerciosGuardia.filter((c) => {
      if (rubroBuscado && c.rubro?.nombre !== rubroBuscado) return false;
      if (
        qLower &&
        !c.nombre.toLowerCase().includes(qLower) &&
        !(c.rubro?.nombre || '').toLowerCase().includes(qLower) &&
        !(c.direccion || '').toLowerCase().includes(qLower) &&
        !(c.descripcion_corta || '').toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });
  }, [comerciosGuardia, filtro, qLower]);

  const sinResultados =
    !mostrarFarmacia &&
    emergenciasFiltradas.length === 0 &&
    lugaresGuiaFiltrados.length === 0 &&
    oficiosFiltrados.length === 0 &&
    comerciosFiltrados.length === 0;

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 sm:py-8 space-y-6 animate-in fade-in duration-300">
      {/* BANNER URGENCIAS */}
      <div className="bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 rounded-3xl p-5 sm:p-8 text-white shadow-xl space-y-4">
        <div className="inline-flex items-center gap-1.5 bg-white/20 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider backdrop-blur-md">
          <Siren className="w-4 h-4 animate-pulse" /> Atención Inmediata
        </div>
        <h1 className="text-2xl sm:text-3xl font-black">De Guardia y Urgencias 24hs en Nogoyá</h1>
        <p className="text-xs sm:text-sm text-rose-100 max-w-2xl leading-relaxed">
          Acceso directo en un toque a emergencias públicas, bomberos, policía, hospitales, sanatorios, farmacia de turno, estaciones de servicio, remises y técnicos 24 horas.
        </p>

        {/* BARRA DE BÚSQUEDA + LISTA DESPLEGABLE DE RUBROS (RESPONSIVA SIN CORTES) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          {/* Buscador */}
          <div className="relative md:col-span-7 min-w-0">
            <Search className="w-4 h-4 text-rose-200 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar bomberos, policía, remís, hospital..."
              className="w-full h-11 pl-10 pr-10 rounded-2xl bg-white/15 placeholder:text-rose-100/80 text-white text-xs sm:text-sm font-bold border border-white/25 focus:outline-none focus:ring-2 focus:ring-white/70"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-rose-100 hover:text-white"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Lista desplegable (Select) */}
          <div className="relative md:col-span-5 min-w-0">
            <Filter className="w-4 h-4 text-rose-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Filtrar urgencias por categoría o rubro"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              className="w-full h-11 pl-10 pr-8 rounded-2xl bg-white text-gray-900 text-xs sm:text-sm font-extrabold border border-white/40 shadow-md focus:outline-none focus:ring-2 focus:ring-white/80 cursor-pointer truncate"
            >
              {gruposFiltro.map(({ grupo, opciones }) => (
                <optgroup key={grupo} label={grupo}>
                  {opciones.map((op) => (
                    <option key={op.id} value={op.id}>
                      {op.label} ({op.count})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-gray-500 font-bold animate-pulse">
          Cargando guardias y teléfonos de urgencia...
        </div>
      ) : sinResultados ? (
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-200 dark:border-gray-700 p-10 text-center space-y-3">
          <p className="text-sm font-extrabold text-gray-800 dark:text-white">
            No encontramos guardias con ese filtro o búsqueda
          </p>
          <button
            type="button"
            onClick={() => {
              setFiltro('todos');
              setBusqueda('');
            }}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold transition"
          >
            Ver todos los servicios 24hs
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* 1. FARMACIA DE TURNO HOY */}
          {mostrarFarmacia && farmaciaTurno && (
            <section className="space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <HeartPulse className="w-4 h-4" /> Farmacia de Turno Hoy
              </h2>
              <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-black text-gray-900 dark:text-white">{farmaciaTurno.nombre}</h3>
                  <p className="text-xs text-gray-600 dark:text-gray-300 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-600" /> {farmaciaTurno.direccion || 'Nogoyá'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {farmaciaTurno.telefono && (
                    <a href={`tel:${farmaciaTurno.telefono}`} className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5">
                      <Phone className="w-4 h-4" /> Llamar
                    </a>
                  )}
                  {wpFarmacia.isValid && (
                    <a href={buildWhatsAppUrl(wpFarmacia.normalized, 'Hola! Consulta por farmacia de turno.')} target="_blank" rel="noopener noreferrer" className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5">
                      <MessageCircle className="w-4 h-4" /> WhatsApp
                    </a>
                  )}
                  <Link to={`/comercio/${farmaciaTurno.slug}`} className="px-4 py-2.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-bold inline-flex items-center gap-1">
                    Ficha <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </section>
          )}

          {/* 2. TELÉFONOS DE EMERGENCIA PÚBLICA */}
          {emergenciasFiltradas.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-gray-600 dark:text-gray-300 flex items-center gap-2">
                <Flame className="w-4 h-4 text-rose-600" /> Emergencias Públicas ({emergenciasFiltradas.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {emergenciasFiltradas.map((item) => {
                  const wp = normalizeWhatsAppNumber(item.whatsapp ?? '');
                  return (
                    <div key={item.id} className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-extrabold text-sm text-gray-900 dark:text-white truncate">{item.nombre}</h3>
                          {item.es_24hs && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-extrabold shrink-0">
                              24HS
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500 truncate">{item.direccion}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {wp.isValid && (
                          <a
                            href={buildWhatsAppUrl(wp.normalized, `Hola ${item.nombre}, me comunico desde NOGOYORK.`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition"
                            title="WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {item.telefono && (
                          <a
                            href={`tel:${item.telefono}`}
                            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5"
                          >
                            <Phone className="w-3.5 h-3.5" /> {item.telefono}
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. LUGARES Y SERVICIOS DE ATENCIÓN 24 HS (DESDE GUÍA ÚTIL) */}
          {lugaresGuiaFiltrados.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4" /> Atención y Guardias 24 hs — Guía Útil ({lugaresGuiaFiltrados.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {lugaresGuiaFiltrados.map((item) => {
                  const wp = normalizeWhatsAppNumber(item.whatsapp ?? '');
                  const mapsUrl =
                    item.latitud != null && item.longitud != null
                      ? `https://www.google.com/maps/search/?api=1&query=${item.latitud},${item.longitud}`
                      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          `${item.nombre}, ${item.direccion}, Nogoyá, Entre Ríos`
                        )}`;

                  return (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-200 text-[10px] font-extrabold uppercase">
                            {item.categoria}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold inline-flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" /> 24 HS
                          </span>
                        </div>
                        <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">{item.nombre}</h3>
                        <p className="text-xs text-gray-500 flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 text-sky-600 shrink-0" /> {item.direccion}
                        </p>
                        {item.horarios && (
                          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            {item.horarios}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {wp.isValid && (
                          <a
                            href={buildWhatsAppUrl(wp.normalized, `Hola ${item.nombre}, me comunico desde NOGOYORK 24hs.`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                        )}
                        {item.telefono && (
                          <a
                            href={`tel:${item.telefono}`}
                            className="px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" /> {item.telefono}
                          </a>
                        )}
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl transition"
                          title="Cómo llegar"
                        >
                          <Navigation className="w-3.5 h-3.5 text-sky-600" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. OFICIOS & TÉCNICOS DE URGENCIA 24HS */}
          {oficiosFiltrados.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-2">
                <Wrench className="w-4 h-4" /> Técnicos y Oficios con Urgencias 24hs ({oficiosFiltrados.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {oficiosFiltrados.map((oficio) => {
                  const wp = normalizeWhatsAppNumber(oficio.whatsapp);
                  return (
                    <div key={oficio.id} className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold uppercase">
                          {oficio.oficio_rubro}
                        </span>
                        <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">{oficio.nombre}</h3>
                        <p className="text-xs text-gray-500 line-clamp-1">{oficio.descripcion_corta}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {oficio.telefono && (
                          <a href={`tel:${oficio.telefono}`} className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5" /> Llamar
                          </a>
                        )}
                        {wp.isValid && (
                          <a
                            href={buildWhatsAppUrl(wp.normalized, `Hola ${oficio.nombre}! Necesito una urgencia de ${oficio.oficio_rubro} (visto en NOGOYORK 24hs).`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5. COMERCIOS DE GUARDIA / AUXILIO / REMISES */}
          {comerciosFiltrados.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-brand-600 dark:text-brand-400 flex items-center gap-2">
                <Store className="w-4 h-4" /> Comercios de Guardia, Auxilio y Traslados ({comerciosFiltrados.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {comerciosFiltrados.map((c) => {
                  const wp = normalizeWhatsAppNumber(c.whatsapp ?? '');
                  return (
                    <div key={c.id} className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] font-extrabold uppercase text-brand-600">{c.rubro?.nombre}</span>
                        <h3 className="font-extrabold text-sm text-gray-900 dark:text-white">{c.nombre}</h3>
                        <p className="text-xs text-gray-500 line-clamp-1">{c.direccion}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {c.telefono && (
                          <a href={`tel:${c.telefono}`} className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5" /> Llamar
                          </a>
                        )}
                        {wp.isValid && (
                          <a
                            href={buildWhatsAppUrl(wp.normalized, `Hola ${c.nombre}! Te contacto desde NOGOYORK Urgencias.`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                        )}
                        <Link to={`/comercio/${c.slug}`} className="px-3 py-2 bg-gray-100 dark:bg-gray-700 rounded-xl text-xs font-bold">
                          Ficha
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};