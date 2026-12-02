import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { getCachedData, setCachedData } from '@/lib/offlineStore';
import { GuiaUtilItem } from '@/types/database.types';
import { CartelQrModal } from '@/components/CartelQrModal';
import { DOMINIO_QR, slugLimpio } from '@/lib/rutasQr';
import {
  es24hsFlag,
  estaAbiertoGuiaAhora,
  type FranjaHorarioGuia,
} from '@/lib/horariosGuia';
import {
  ArrowLeft,
  Phone,
  MapPin,
  Shield,
  ShieldAlert,
  HeartPulse,
  Building2,
  Flame,
  Fuel,
  Car,
  Bus,
  Navigation,
  Loader2,
  Landmark,
  Filter,
  Stethoscope,
  Clock,
  MessageCircle,
  Images,
  Eye,
  QrCode,
  Search,
} from 'lucide-react';

export interface GuiaItem extends GuiaUtilItem {
  whatsapp?: string | null;
  descripcion?: string | null;
  fotos?: string[] | null;
  es_24hs?: boolean | string | null;
  horarios?: string | null;
  franjas_horarias?: FranjaHorarioGuia[] | null;
  visible?: boolean;
}

const formatWhatsAppUrl = (rawPhone: string, nombreLugar: string) => {
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (!digits.startsWith('54')) digits = `549${digits}`;
  const text = encodeURIComponent(`Hola ${nombreLugar}, me comunico desde NOGOYORK.`);
  return `https://wa.me/${digits}?text=${text}`;
};

const getGuiaUrl = (id: string) => `${DOMINIO_QR}/guia/${encodeURIComponent(id)}`;

export const GuiaUtilPage: React.FC = () => {
  const [items, setItems] = useState<GuiaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [categoriaActiva, setCategoriaActiva] = useState('Todas');
  const [solo24hs, setSolo24hs] = useState(false);
  const [soloAbiertoAhora, setSoloAbiertoAhora] = useState(false);
  const [qrItem, setQrItem] = useState<GuiaItem | null>(null);

  useEffect(() => {
    document.title = 'Guía Útil de Nogoyá: Emergencias, Hospitales, Policía y Servicios | NOGOYORK';
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        'Guía Útil de Nogoyá, Entre Ríos: teléfonos de emergencia, policía, bomberos, hospitales, clínicas, estaciones de servicio, remises y horarios 24 hs.'
      );
    }
  }, []);

  useEffect(() => {
    let cancelado = false;

    const cargar = async () => {
      setLoading(true);
      const gLocal = await getCachedData<GuiaItem[]>('guia_util_global');
      if (!cancelado && gLocal && gLocal.length > 0) {
        setItems(gLocal.filter((g) => g.visible !== false));
        setLoading(false);
      }

      if (navigator.onLine) {
        try {
          const { data, error } = await supabase
            .from('guia_util')
            .select('*')
            .neq('visible', false)
            .order('urgencia', { ascending: false })
            .order('orden', { ascending: true })
            .order('nombre', { ascending: true });

          if (!cancelado && !error && data) {
            setItems(data as GuiaItem[]);
            void setCachedData('guia_util_global', data);
          }
        } catch (err) {
          console.warn('Fallo de red en GuiaUtilPage. Usando caché local...', err);
        }
      }

      if (!cancelado) setLoading(false);
    };

    void cargar();
    return () => {
      cancelado = true;
    };
  }, []);

  const categoriasBase = [
    'Emergencias',
    'Policía',
    'Bomberos',
    'Hospitales y Sanatorios',
    'Clínicas y Consultorios',
    'Salud',
    'Estaciones de Servicio',
    'Remises y Taxis',
    'Transporte',
    'Trámites y Municipio',
    'Iglesias y Culto',
  ];

  const categoriasExtras = Array.from(
    new Set(items.map((i) => i.categoria).filter((c) => c && !categoriasBase.includes(c)))
  );

  const categorias = ['Todas', ...categoriasBase, ...categoriasExtras];

  const qNorm = busqueda.trim().toLowerCase();

  const itemsFiltrados = items.filter((i) => {
    const matchCat = categoriaActiva === 'Todas' || i.categoria === categoriaActiva;
    const match24 = !solo24hs || es24hsFlag(i.es_24hs);
    const matchAbierto =
      !soloAbiertoAhora || estaAbiertoGuiaAhora({ ...i, es_24hs: es24hsFlag(i.es_24hs) });
    const matchTexto =
      !qNorm ||
      i.nombre.toLowerCase().includes(qNorm) ||
      i.categoria.toLowerCase().includes(qNorm) ||
      (i.direccion || '').toLowerCase().includes(qNorm) ||
      (i.telefono || '').toLowerCase().includes(qNorm);

    return matchCat && match24 && matchAbierto && matchTexto;
  });

  const contarPorCategoria = (cat: string) =>
    cat === 'Todas' ? items.length : items.filter((i) => i.categoria === cat).length;

  const total24hs = items.filter((i) => es24hsFlag(i.es_24hs)).length;
  const totalAbiertosAhora = items.filter((i) =>
    estaAbiertoGuiaAhora({ ...i, es_24hs: es24hsFlag(i.es_24hs) })
  ).length;

  const getCategoriaIcon = (cat: string) => {
    switch (cat) {
      case 'Emergencias':
      case 'Bomberos':
        return <Flame className="w-4 h-4 text-rose-500" />;
      case 'Policía':
        return <Shield className="w-4 h-4 text-blue-600" />;
      case 'Hospitales y Sanatorios':
        return <HeartPulse className="w-4 h-4 text-emerald-600" />;
      case 'Clínicas y Consultorios':
        return <Stethoscope className="w-4 h-4 text-teal-500" />;
      case 'Salud':
        return <HeartPulse className="w-4 h-4 text-emerald-500" />;
      case 'Estaciones de Servicio':
        return <Fuel className="w-4 h-4 text-amber-500" />;
      case 'Remises y Taxis':
        return <Car className="w-4 h-4 text-indigo-500" />;
      case 'Transporte':
        return <Bus className="w-4 h-4 text-blue-500" />;
      case 'Iglesias y Culto':
        return <Landmark className="w-4 h-4 text-purple-500" />;
      case 'Trámites y Municipio':
      default:
        return <Building2 className="w-4 h-4 text-sky-500" />;
    }
  };

  return (
    <>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5 animate-in fade-in duration-300">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 hover:underline"
          >
            <ArrowLeft className="w-4 h-4" /> Volver al mapa de Nogoyá
          </Link>
        </div>

        {/* Cabecera idéntica a Guía Útil */}
        <header className="bg-gradient-to-r from-sky-600 to-blue-700 rounded-3xl p-5 sm:p-6 text-white shadow-lg flex items-center gap-3.5">
          <div className="p-3 bg-white/20 rounded-2xl backdrop-blur-md shrink-0">
            <ShieldAlert className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="font-black text-xl sm:text-2xl">Guía Útil de Nogoyá</h1>
            <p className="text-xs sm:text-sm text-sky-100 mt-0.5">
              Emergencias, policía, bomberos, estaciones, remises, salud y dependencias públicas
            </p>
          </div>
        </header>

        {/* Barra de búsqueda y filtros */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-200 dark:border-gray-700 shadow-sm space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar policía, hospital, bomberos, remís, estación, teléfono..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl text-xs sm:text-sm bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-1 min-w-[200px]">
              <label
                htmlFor="guia-page-rubro-select"
                className="text-xs font-bold text-gray-600 dark:text-gray-300 flex items-center gap-1 shrink-0"
              >
                <Filter className="w-3.5 h-3.5 text-sky-600" />
                Rubro:
              </label>
              <select
                id="guia-page-rubro-select"
                value={categoriaActiva}
                onChange={(e) => setCategoriaActiva(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl text-xs font-bold bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-white border border-gray-200 dark:border-gray-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500 cursor-pointer"
              >
                {categorias.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'Todas'
                      ? `Todos los rubros (${contarPorCategoria(cat)})`
                      : `${cat} (${contarPorCategoria(cat)})`}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setSoloAbiertoAhora((prev) => !prev)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition shrink-0 ${
                  soloAbiertoAhora
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-sky-500'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Abierto ahora ({totalAbiertosAhora})
              </button>

              <button
                type="button"
                onClick={() => setSolo24hs((prev) => !prev)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition shrink-0 ${
                  solo24hs
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-gray-50 dark:bg-gray-900 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:border-emerald-500'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                24 hs ({total24hs})
              </button>
            </div>
          </div>
        </div>

        {/* Listado de fichas */}
        <div className="space-y-3">
          {loading ? (
            <div className="py-12 flex justify-center text-sky-600">
              <Loader2 className="w-7 h-7 animate-spin" />
            </div>
          ) : itemsFiltrados.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-10 text-center border border-gray-200 dark:border-gray-700 text-gray-500 space-y-1">
              <p className="font-bold text-sm">No hay contactos cargados con este filtro</p>
              <p className="text-xs">Probá cambiar de rubro, limpiar la búsqueda o desactivar los filtros de horario.</p>
            </div>
          ) : (
            itemsFiltrados.map((item) => {
              const waUrl = item.whatsapp ? formatWhatsAppUrl(item.whatsapp, item.nombre) : '';
              const fotos = Array.isArray(item.fotos) ? item.fotos : [];
              const itemEs24 = es24hsFlag(item.es_24hs);
              const abiertoAhora = estaAbiertoGuiaAhora({ ...item, es_24hs: itemEs24 });
              const mapsUrl =
                item.latitud && item.longitud
                  ? `https://www.google.com/maps/search/?api=1&query=${item.latitud},${item.longitud}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${item.nombre}, ${item.direccion}, Nogoyá, Entre Ríos`
                    )}`;

              return (
                <div
                  key={item.id}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition shadow-sm ${
                    item.urgencia
                      ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/50'
                      : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 hover:border-sky-400'
                  }`}
                >
                  <Link
                    to={`/guia/${encodeURIComponent(item.id)}`}
                    className="flex items-start gap-3 group min-w-0 flex-1"
                  >
                    {fotos.length > 0 && (
                      <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-gray-200 dark:border-gray-700 bg-gray-100">
                        <img
                          src={fotos[0]}
                          alt={item.nombre}
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                        />
                        {fotos.length > 1 && (
                          <span className="absolute bottom-1 right-1 px-1 py-0.2 rounded bg-black/70 text-white text-[9px] font-bold inline-flex items-center gap-0.5">
                            <Images className="w-2.5 h-2.5" /> {fotos.length}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        {getCategoriaIcon(item.categoria)}
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          {item.categoria}
                        </span>
                        {itemEs24 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">
                            24 HS
                          </span>
                        )}
                        {abiertoAhora && !itemEs24 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                            ABIERTO AHORA
                          </span>
                        )}
                        {item.urgencia && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white animate-pulse">
                            URGENCIA
                          </span>
                        )}
                      </div>

                      <h2 className="font-extrabold text-base text-gray-900 dark:text-white group-hover:text-sky-600 transition">
                        {item.nombre}
                      </h2>

                      <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" /> {item.direccion}
                      </p>

                      {item.horarios && (
                        <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 shrink-0" /> {item.horarios}
                        </p>
                      )}
                    </div>
                  </Link>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-gray-200/60 dark:border-gray-700/60">
                    <Link
                      to={`/guia/${encodeURIComponent(item.id)}`}
                      className="px-3 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-sky-700 dark:text-sky-300 text-xs font-extrabold inline-flex items-center justify-center gap-1 transition"
                      title="Ver ficha y fotos"
                    >
                      <Eye className="w-3.5 h-3.5" /> Ficha
                    </Link>

                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition"
                        title="Enviar WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                      </a>
                    )}

                    {item.telefono && (
                      <a
                        href={`tel:${item.telefono}`}
                        className={`px-3 py-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1 shadow-sm transition ${
                          item.urgencia
                            ? 'bg-rose-600 hover:bg-rose-700 text-white'
                            : 'bg-sky-600 hover:bg-sky-700 text-white'
                        }`}
                      >
                        <Phone className="w-3.5 h-3.5" /> {item.telefono}
                      </a>
                    )}

                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 text-xs font-bold inline-flex items-center justify-center transition"
                      title="Cómo llegar en Google Maps"
                    >
                      <Navigation className="w-3.5 h-3.5 text-sky-600" />
                    </a>

                    <button
                      type="button"
                      onClick={() => setQrItem(item)}
                      className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-600 dark:text-purple-300 text-xs font-bold inline-flex items-center justify-center transition"
                      title="Ver y descargar cartel QR"
                      aria-label={`Cartel QR de ${item.nombre}`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {qrItem && (
        <CartelQrModal
          isOpen={Boolean(qrItem)}
          onClose={() => setQrItem(null)}
          nombre={qrItem.nombre}
          slug={slugLimpio(qrItem.nombre) || 'guia-util'}
          subtitulo={`Guía Útil · ${qrItem.categoria}`}
          urlFicha={getGuiaUrl(qrItem.id)}
          tituloModal="Cartel QR — Guía Útil"
        />
      )}
    </>
  );
};

export default GuiaUtilPage;