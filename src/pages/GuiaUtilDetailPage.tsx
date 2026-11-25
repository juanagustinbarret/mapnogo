import React, { useEffect, useState } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { getCachedData, setCachedData } from '@/lib/offlineStore';
import { GuiaUtilItem } from '@/types/database.types';
import { CartelQrModal } from '@/components/CartelQrModal';
import { DOMINIO_QR, slugLimpio } from '@/lib/rutasQr';
import {
  ArrowLeft,
  Phone,
  MapPin,
  Navigation,
  Clock,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  QrCode,
  Loader2,
  Shield,
  ShieldAlert,
  HeartPulse,
  Building2,
  Flame,
  Fuel,
  Car,
  Bus,
  Landmark,
  Stethoscope,
  Share2,
} from 'lucide-react';

export interface GuiaDetalle extends GuiaUtilItem {
  whatsapp?: string | null;
  descripcion?: string | null;
  fotos?: string[] | null;
  es_24hs?: boolean;
  visible?: boolean;
  horarios?: string | null;
  slug?: string | null;
}

const formatWhatsAppUrl = (rawPhone: string, nombreLugar: string) => {
  let digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (!digits.startsWith('54')) digits = `549${digits}`;
  const text = encodeURIComponent(`Hola ${nombreLugar}, me comunico desde NOGOYORK.`);
  return `https://wa.me/${digits}?text=${text}`;
};

function normalizarClave(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function encontrarEnLista(lista: GuiaDetalle[], rawObjetivo: string): GuiaDetalle | null {
  const limpio = decodeURIComponent(rawObjetivo).trim().replace(/^guia-/i, '');
  const clave = normalizarClave(limpio);
  if (!clave) return null;

  return (
    lista.find((g) => String(g.id).toLowerCase() === limpio.toLowerCase()) ??
    lista.find((g) => g.slug && normalizarClave(g.slug) === clave) ??
    lista.find((g) => normalizarClave(g.nombre) === clave) ??
    lista.find((g) => normalizarClave(g.nombre).includes(clave) || clave.includes(normalizarClave(g.nombre))) ??
    null
  );
}

export const GuiaUtilDetailPage: React.FC<{ idDirecto?: string }> = ({ idDirecto }) => {
  const { id: idParam } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const idObjetivo = idDirecto ?? idParam ?? searchParams.get('guia') ?? '';

  const [item, setItem] = useState<GuiaDetalle | null>(null);
  const [loading, setLoading] = useState(true);
  const [fotoActivaIdx, setFotoActivaIdx] = useState(0);
  const [modalQrOpen, setModalQrOpen] = useState(false);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!idObjetivo) {
      setLoading(false);
      return;
    }

    let cancelado = false;

    const cargarFicha = async () => {
      setLoading(true);
      const limpio = decodeURIComponent(idObjetivo).trim().replace(/^guia-/i, '');

      // 1. Intentar primero desde caché local para respuesta instantánea
      const gLocal = await getCachedData<GuiaDetalle[]>('guia_util_global');
      if (!cancelado && gLocal && gLocal.length > 0) {
        const matchLocal = encontrarEnLista(gLocal, limpio);
        if (matchLocal) {
          setItem(matchLocal);
          setLoading(false);
        }
      }

      // 2. Buscar directo en Supabase por UUID si es UUID válido
      if (navigator.onLine && ES_UUID.test(limpio)) {
        const { data, error } = await supabase
          .from('guia_util')
          .select('*')
          .eq('id', limpio)
          .maybeSingle();

        if (!cancelado && !error && data) {
          setItem(data as GuiaDetalle);
          setLoading(false);
          return;
        }
      }

      // 3. Traer todos los registros de guia_util y buscar por id / slug / nombre
      if (navigator.onLine) {
        const { data: todos, error } = await supabase.from('guia_util').select('*');
        if (!cancelado && !error && todos && todos.length > 0) {
          void setCachedData('guia_util_global', todos);
          const match = encontrarEnLista(todos as GuiaDetalle[], limpio);
          if (match) {
            setItem(match);
            setLoading(false);
            return;
          }
        }
      }

      if (!cancelado) setLoading(false);
    };

    void cargarFicha();
    return () => {
      cancelado = true;
    };
  }, [idObjetivo]);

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

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-8 gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-sky-600" />
        <p className="text-sm font-bold text-gray-700 dark:text-gray-200">
          Cargando ficha de Guía Útil...
        </p>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="max-w-xl mx-auto p-10 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-sky-600 mx-auto" />
        <p className="text-base font-bold text-gray-800 dark:text-gray-100">
          No encontramos esta ficha en Guía Útil.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-sky-600 text-white rounded-xl text-xs font-extrabold"
        >
          <ArrowLeft className="w-4 h-4" /> Ir al inicio de NOGOYORK
        </Link>
      </div>
    );
  }

  const fotos = Array.isArray(item.fotos) ? item.fotos : [];
  const waUrl = item.whatsapp ? formatWhatsAppUrl(item.whatsapp, item.nombre) : '';
  const mapsUrl =
    item.latitud && item.longitud
      ? `https://www.google.com/maps/search/?api=1&query=${item.latitud},${item.longitud}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${item.nombre}, ${item.direccion}, Nogoyá, Entre Ríos`
        )}`;
  const urlFichaQr = `${DOMINIO_QR}/guia/${encodeURIComponent(item.id)}`;

  const handleCompartir = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${item.nombre} — Guía Útil de Nogoyá`,
          text: `${item.categoria} · ${item.direccion}`,
          url: urlFichaQr,
        });
        return;
      } catch {
        // Fallback a portapapeles
      }
    }
    await navigator.clipboard.writeText(urlFichaQr);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8 space-y-5 animate-in fade-in duration-300">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al mapa de Nogoyá
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCompartir}
            className="px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition"
          >
            <Share2 className="w-3.5 h-3.5 text-sky-600" />
            {copiado ? '¡Copiado!' : 'Compartir'}
          </button>

          <button
            type="button"
            onClick={() => setModalQrOpen(true)}
            className="px-3 py-1.5 bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300 hover:bg-purple-100 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition"
          >
            <QrCode className="w-4 h-4" /> Cartel QR
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-200 dark:border-gray-700 shadow-lg overflow-hidden">
        <div className="bg-gradient-to-r from-sky-600 to-blue-700 px-6 py-4 text-white flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span className="text-xs font-extrabold uppercase tracking-wider">
            Guía Útil de Nogoyá
          </span>
        </div>

        <div className="p-6 space-y-5">
          {fotos.length > 0 && (
            <div className="space-y-2.5">
              <div className="relative w-full h-64 sm:h-80 rounded-2xl overflow-hidden bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
                <img
                  src={fotos[fotoActivaIdx] || fotos[0]}
                  alt={`${item.nombre} - Foto ${fotoActivaIdx + 1}`}
                  className="w-full h-full object-cover"
                />

                {fotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setFotoActivaIdx((prev) => (prev === 0 ? fotos.length - 1 : prev - 1))
                      }
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/55 hover:bg-black/75 text-white transition"
                      aria-label="Foto anterior"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFotoActivaIdx((prev) => (prev === fotos.length - 1 ? 0 : prev + 1))
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/55 hover:bg-black/75 text-white transition"
                      aria-label="Foto siguiente"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/65 text-white text-[11px] font-bold">
                      {fotoActivaIdx + 1} / {fotos.length}
                    </span>
                  </>
                )}
              </div>

              {fotos.length > 1 && (
                <div className="grid grid-cols-5 gap-2">
                  {fotos.map((fotoUrl, i) => (
                    <button
                      key={`${fotoUrl}-${i}`}
                      type="button"
                      onClick={() => setFotoActivaIdx(i)}
                      className={`aspect-square rounded-xl overflow-hidden border-2 transition ${
                        fotoActivaIdx === i
                          ? 'border-sky-600 ring-2 ring-sky-400/50'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={fotoUrl} alt={`Miniatura ${i + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              {getCategoriaIcon(item.categoria)}
              <span className="text-xs font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                {item.categoria}
              </span>
              {item.es_24hs && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-600 text-white">
                  24 HS
                </span>
              )}
              {item.urgencia && (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">
                  URGENCIA
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white">
              {item.nombre}
            </h1>

            <div className="space-y-1.5 text-sm text-gray-600 dark:text-gray-300">
              <p className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-600 shrink-0" />
                <span>{item.direccion}</span>
              </p>

              {item.horarios && (
                <p className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>{item.horarios}</span>
                </p>
              )}
            </div>

            {item.descripcion && (
              <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-900/60 border border-gray-200 dark:border-gray-700 text-xs sm:text-sm text-gray-700 dark:text-gray-200 leading-relaxed whitespace-pre-line">
                {item.descripcion}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-gray-200 dark:border-gray-700">
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition"
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </a>
            )}

            {item.telefono && (
              <a
                href={`tel:${item.telefono}`}
                className={`px-4 py-3 rounded-2xl text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition ${
                  item.urgencia
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-sky-600 hover:bg-sky-700'
                }`}
              >
                <Phone className="w-4 h-4" /> Llamar ({item.telefono})
              </a>
            )}

            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-3 rounded-2xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 transition"
            >
              <Navigation className="w-4 h-4 text-sky-600" /> Cómo llegar
            </a>
          </div>
        </div>
      </div>

      <CartelQrModal
        isOpen={modalQrOpen}
        onClose={() => setModalQrOpen(false)}
        nombre={item.nombre}
        slug={slugLimpio(item.nombre) || 'guia-util'}
        subtitulo={`Guía Útil · ${item.categoria}`}
        urlFicha={urlFichaQr}
        tituloModal="Cartel QR — Guía Útil"
      />
    </div>
  );
};

export default GuiaUtilDetailPage;