import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { setCachedData, getCachedData } from '@/lib/offlineStore';
import { Comercio, Rubro, HorarioAtencion, Oficio, GuiaUtilItem } from '@/types/database.types';
import type { UbicacionUsuario } from '@/components/InteractiveMap';
import { GuiaUtilModal } from '@/components/GuiaUtilModal';
import { WidgetClima } from '@/components/WidgetClima';
import { MarquesinaAvisos } from '@/components/MarquesinaAvisos';
import { SmartSearch } from '@/components/SmartSearch';
import { COLUMNAS_LISTADO_COMERCIO } from '@/lib/columnasPublicas';
import { pedirComerciosConOfertas, pedirPuntajes } from '@/lib/datosFiltros';

const InteractiveMap = lazy(() =>
  import('@/components/InteractiveMap').then((m) => ({ default: m.InteractiveMap }))
);
import { formatearPuntaje } from '@/lib/puntaje';
import type { PuntajePropio } from '@/lib/puntajePropio';
import {
  MapPin,
  Store,
  LocateFixed,
  Navigation,
  Clock,
  Sparkles,
  CheckCircle2,
  SlidersHorizontal,
  Bike,
  HeartPulse,
  MessageCircle,
  ArrowRight,
  Banknote,
  Building2,
  Tag,
  Star,
  Moon,
  Info,
  CreditCard,
  Wrench,
  Fuel,
  Coffee,
  UtensilsCrossed,
  Wheat,
  Salad,
  Scissors,
  Car,
  Hammer,
  ChevronDown,
  Zap,
  LayoutGrid,
  X,
  Rocket,
  Stethoscope,
  Shield,
  Flame,
  Phone,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { esHorario24Hs, evaluarEstadoHorario } from '@/lib/scheduleEvaluator';
import { InsigniaRubro } from '@/components/InsigniaRubro';
import {
  estadoDeliveryDelComercio,
  momentoArgentina,
  textoEstadoDelivery,
  textoMomentoElegido,
  type MomentoElegido,
  type RangoDelivery,
} from '@/lib/delivery';
import { FiltroDeliveryBotonPrincipal, FiltroDeliveryBotonConsulta } from '@/components/FiltroDelivery';
import { posicionDeComercio, useGeocodificarComercios } from '@/lib/ubicacionComercios';
import { hoyArgentina } from '@/lib/fechasArgentina';
import { buildWhatsAppUrl, normalizeWhatsAppNumber } from '@/lib/whatsapp';
import {
  filtrarComerciosMapa,
  esNuevo,
  DIAS_NUEVO,
  PUNTAJE_MINIMO,
  RESENAS_MINIMAS,
  type FiltrosMapa,
} from '@/lib/filtrosAvanzados';

type ComercioListado = Comercio & {
  es_emprendimiento?: boolean | null;
};

type FiltroGuiaRapido = 'todos' | 'policia' | 'salud' | 'bomberos';

function calcularDistanciaKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

function formatearDistanciaTexto(distanciaKm: number | null): string {
  if (distanciaKm === null) return '';
  if (distanciaKm < 1) {
    return `a ${Math.round(distanciaKm * 1000)} m`;
  }
  return `a ${distanciaKm.toFixed(1)} km`;
}

async function obtenerUbicacionGeocodificada(lat: number, lng: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=14`
    );
    if (!res.ok) throw new Error('Error en geocodificación');
    const data = await res.json();

    const ciudad =
      data.address?.city ||
      data.address?.town ||
      data.address?.village ||
      data.address?.municipality ||
      'Nogoyá';

    return ciudad;
  } catch {
    return 'Ubicación GPS detectada';
  }
}

function textoTiene24Hs(texto: string): boolean {
  const norm = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return /\b24\s*hs\b|\b24\s*h\b|\b24\s*horas\b|\b24hs\b|00:00\s*[-–aA]\s*(24:00|23:59|00:00)/.test(
    norm
  );
}

function textoTieneNocturno(texto: string): boolean {
  if (textoTiene24Hs(texto)) return true;
  const norm = texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return /\bnocturn|\bnoche\b|\bguardia\b|\burgencia/.test(norm);
}

function guiaItemEs24Hs(g: GuiaUtilItem): boolean {
  const extra = g as GuiaUtilItem & {
    es_24hs?: boolean | null;
    horario_texto?: string | null;
    descripcion?: string | null;
    horarios?: HorarioAtencion[] | null;
  };

  if (extra.es_24hs === true) return true;
  if (Array.isArray(extra.horarios) && extra.horarios.length > 0) {
    if (esHorario24Hs(extra.horarios)) return true;
  }

  const combinado = [
    g.nombre ?? '',
    g.categoria ?? '',
    extra.horario_texto ?? '',
    extra.descripcion ?? '',
  ].join(' ');

  return textoTiene24Hs(combinado);
}

function guiaItemEstaAbiertoAhora(g: GuiaUtilItem, ahora: Date): boolean {
  if (guiaItemEs24Hs(g)) return true;

  const extra = g as GuiaUtilItem & {
    horario_texto?: string | null;
    descripcion?: string | null;
    horarios?: HorarioAtencion[] | null;
  };

  if (Array.isArray(extra.horarios) && extra.horarios.length > 0) {
    const estado = evaluarEstadoHorario(extra.horarios, ahora);
    return estado.estado === 'abierto' || estado.estado === 'cierra_pronto';
  }

  if (g.urgencia) return true;

  const combinado = `${g.nombre ?? ''} ${g.categoria ?? ''} ${extra.horario_texto ?? ''} ${extra.descripcion ?? ''}`;
  return textoTiene24Hs(combinado);
}

function guiaItemEsNocturno(g: GuiaUtilItem): boolean {
  if (guiaItemEs24Hs(g) || g.urgencia) return true;
  const extra = g as GuiaUtilItem & {
    horario_texto?: string | null;
    descripcion?: string | null;
  };
  const combinado = `${g.nombre ?? ''} ${g.categoria ?? ''} ${extra.horario_texto ?? ''} ${extra.descripcion ?? ''}`;
  return textoTieneNocturno(combinado);
}

function oficioEs24Hs(o: Oficio): boolean {
  if (o.urgencias_24hs) return true;
  const combinado = [
    o.horario_texto ?? '',
    o.descripcion_corta ?? '',
    o.descripcion_completa ?? '',
    ...(Array.isArray(o.servicios) ? o.servicios : []),
  ].join(' ');
  return textoTiene24Hs(combinado);
}

function oficioEstaAbiertoAhora(o: Oficio): boolean {
  if (oficioEs24Hs(o)) return true;
  const combinado = `${o.horario_texto ?? ''} ${o.descripcion_corta ?? ''}`;
  return textoTiene24Hs(combinado);
}

function oficioEsNocturno(o: Oficio): boolean {
  if (oficioEs24Hs(o)) return true;
  const combinado = `${o.horario_texto ?? ''} ${o.descripcion_corta ?? ''} ${o.descripcion_completa ?? ''}`;
  return textoTieneNocturno(combinado);
}

export const HomeExplorerPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const emprendimientosParam = searchParams.get('emprendimientos') === '1';
  const guiaParam = searchParams.get('guia');

  const [comercios, setComercios] = useState<ComercioListado[]>([]);
  const [oficiosMapa, setOficiosMapa] = useState<Oficio[]>([]);
  const [guiaUtilMapa, setGuiaUtilMapa] = useState<GuiaUtilItem[]>([]);
  const [capaMapa, setCapaMapa] = useState<
    'todos' | 'comercios' | 'emprendimientos' | 'oficios' | 'guia_util'
  >(emprendimientosParam ? 'emprendimientos' : 'todos');

  const [loadingComercios, setLoadingComercios] = useState(true);
  const [rubros, setRubros] = useState<Rubro[]>([]);
  const [horarios, setHorarios] = useState<Record<string, HorarioAtencion[]>>({});
  const [search, setSearch] = useState('');
  const [selectedRubro, setSelectedRubro] = useState<string>('');
  const [medioPago, setMedioPago] = useState<string>('');

  const [soloConOfertas, setSoloConOfertas] = useState(false);
  const [soloMejorPuntaje, setSoloMejorPuntaje] = useState(false);
  const [soloNuevos, setSoloNuevos] = useState(false);
  const [soloNocturno, setSoloNocturno] = useState(false);
  const [solo24Hs, setSolo24Hs] = useState(false);
  const [soloEmprendimientos, setSoloEmprendimientos] = useState(emprendimientosParam);

  useEffect(() => {
    setSoloEmprendimientos(emprendimientosParam);
    setCapaMapa(emprendimientosParam ? 'emprendimientos' : 'todos');
  }, [emprendimientosParam]);

  // FILTROS RÁPIDOS
  const [soloCobroServicios, setSoloCobroServicios] = useState(false);
  const [soloAuxilioMecanico, setSoloAuxilioMecanico] = useState(false);
  const [soloEstacionesServicio, setSoloEstacionesServicio] = useState(false);
  const [soloPeluquerias, setSoloPeluquerias] = useState(false);
  const [soloLavaderos, setSoloLavaderos] = useState(false);
  const [soloClinicas, setSoloClinicas] = useState(false);
  const [soloGuiaUtil, setSoloGuiaUtil] = useState(false);
  const [filtroGuiaRapido, setFiltroGuiaRapido] = useState<FiltroGuiaRapido>('todos');
  const [momentoComida, setMomentoComida] = useState<'desayuno_merienda' | 'almuerzo_cena' | null>(
    null
  );
  const [filtroDietario, setFiltroDietario] = useState<'sin_tacc' | 'vegano' | 'vegetariano' | null>(
    null
  );

  // PANELES DESPLEGABLES DE FILTROS
  const [panelAbierto, setPanelAbierto] = useState<'servicios' | 'rubros' | null>(null);

  const [conOfertas, setConOfertas] = useState<Set<string> | null>(null);
  const [puntajes, setPuntajes] = useState<Record<string, PuntajePropio> | null>(null);
  const [cargandoExtra, setCargandoExtra] = useState<'ofertas' | 'puntaje' | null>(null);
  const [errorExtra, setErrorExtra] = useState('');

  const [farmaciaDeTurno, setFarmaciaDeTurno] = useState<ComercioListado | null>(null);
  const [modalGuiaUtilOpen, setModalGuiaUtilOpen] = useState(Boolean(guiaParam));
  const [guiaUtilSeleccionada, setGuiaUtilSeleccionada] = useState<GuiaUtilItem | null>(null);

  useEffect(() => {
    if (!guiaParam) return;
    setModalGuiaUtilOpen(true);

    if (guiaUtilMapa.length === 0) return;
    const limpia = guiaParam.replace(/^guia-/, '');
    const encontrada = guiaUtilMapa.find(
      (g) => String(g.id) === String(guiaParam) || String(g.id) === String(limpia)
    );
    if (encontrada) {
      setGuiaUtilSeleccionada(encontrada);
    }
  }, [guiaParam, guiaUtilMapa]);

  const [soloAbiertos, setSoloAbiertos] = useState(false);
  const [soloDelivery, setSoloDelivery] = useState(false);
  const [momentoDelivery, setMomentoDelivery] = useState<MomentoElegido | null>(null);
  const [soloFarmaciasTurno, setSoloFarmaciasTurno] = useState(false);

  const [delivery, setDelivery] = useState<Record<string, RangoDelivery[]>>({});

  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const actualizar = () => setAhora(new Date());
    const reloj = window.setInterval(actualizar, 60_000);
    const alVolver = () => {
      if (document.visibilityState === 'visible') actualizar();
    };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', actualizar);
    return () => {
      window.clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('focus', actualizar);
    };
  }, []);

  const [radioKm, setRadioKm] = useState<number | null>(null);
  const [ordenamiento, setOrdenamiento] = useState<'cercania' | 'nombre'>('cercania');

  const [userAddress, setUserAddress] = useState<string>('Nogoyá');
  const [userLocation, setUserLocation] = useState<UbicacionUsuario | null>(null);
  const [loadingLoc, setLoadingLoc] = useState(false);
  const [pedidoCentrado, setPedidoCentrado] = useState(0);
  const seguimientoId = useRef<number | null>(null);

  useEffect(() => {
    void fetchData();
  }, []);

  const detenerSeguimiento = useCallback(() => {
    if (seguimientoId.current !== null) {
      navigator.geolocation.clearWatch(seguimientoId.current);
      seguimientoId.current = null;
    }
  }, []);

  useEffect(() => detenerSeguimiento, [detenerSeguimiento]);

  const fetchData = async () => {
    setLoadingComercios(true);

    if (navigator.onLine) {
      try {
        const [{ data: guiaData }, { data: oficiosData }] = await Promise.all([
          supabase
            .from('guia_util')
            .select('*')
            .neq('visible', false)
            .order('urgencia', { ascending: false })
            .order('orden', { ascending: true })
            .order('nombre', { ascending: true }),
          supabase
            .from('oficios')
            .select('*')
            .eq('aprobado', true)
            .eq('habilitado_admin', true)
            .not('latitud', 'is', null)
            .not('longitud', 'is', null),
        ]);

        if (guiaData) {
          setGuiaUtilMapa(guiaData as GuiaUtilItem[]);
          void setCachedData('guia_util_global', guiaData);
        }

        if (oficiosData) {
          setOficiosMapa(oficiosData as Oficio[]);
          void setCachedData('oficios_mapa_global', oficiosData);
        }

        const { data: rubrosData } = await supabase
          .from('rubros')
          .select('*')
          .eq('estado', true)
          .order('orden');
        const pedirComercios = (columnas: string) =>
          supabase
            .from('comercios')
            .select(`${columnas}, rubro:rubros(*)` as '*')
            .eq('aprobado', true)
            .eq('habilitado_admin', true);
        let { data: comerciosData, error: errorComercios } = await pedirComercios(
          COLUMNAS_LISTADO_COMERCIO
        );
        if (errorComercios) ({ data: comerciosData } = await pedirComercios('*'));

        const { data: horariosData } = await supabase.from('horarios_atencion').select('*');

        const fechaHoy = hoyArgentina();
        const pedirTurno = (columnas: string) =>
          supabase
            .from('farmacias_turno')
            .select(`comercio_id, comercio:comercios(${columnas}, rubro:rubros(*))` as '*')
            .eq('fecha', fechaHoy)
            .maybeSingle();
        let { data: turnoData, error: errorTurno } = await pedirTurno(COLUMNAS_LISTADO_COMERCIO);
        if (errorTurno) ({ data: turnoData } = await pedirTurno('*'));

        if (turnoData?.comercio) {
          const fTurno = turnoData.comercio as unknown as ComercioListado;
          setFarmaciaDeTurno(fTurno);
          void setCachedData('farmacia_turno_hoy', fTurno);
        }

        const { data: deliveryData, error: errorDelivery } = await supabase
          .from('horarios_delivery')
          .select('comercio_id, dia_semana, hora_inicio, hora_fin');
        if (errorDelivery)
          console.warn('[delivery] No se pudieron leer los horarios de delivery:', errorDelivery.message);

        const mapaDelivery: Record<string, RangoDelivery[]> = {};
        if (deliveryData) {
          deliveryData.forEach((d) => {
            (mapaDelivery[d.comercio_id] ??= []).push(d);
          });
          setDelivery(mapaDelivery);
          void setCachedData('mapa_delivery_global', mapaDelivery);
        }

        if (rubrosData) {
          setRubros(rubrosData);
          void setCachedData('rubros_global', rubrosData);
        }

        const mapaHorarios: Record<string, HorarioAtencion[]> = {};
        if (horariosData) {
          horariosData.forEach((h) => {
            if (!mapaHorarios[h.comercio_id]) mapaHorarios[h.comercio_id] = [];
            mapaHorarios[h.comercio_id].push(h);
          });
          setHorarios(mapaHorarios);
          void setCachedData('mapa_horarios_global', mapaHorarios);
        }

        if (comerciosData) {
          setComercios(comerciosData as ComercioListado[]);
          void setCachedData('comercios_listado_global', comerciosData);

          comerciosData.forEach((c) => {
            if (c.slug) {
              void setCachedData(`comercio_slug_${c.slug.toLowerCase()}`, c);
            }
            if (mapaHorarios[c.id]) {
              void setCachedData(`horarios_${c.id}`, mapaHorarios[c.id]);
            }
          });
        }

        setLoadingComercios(false);
        return;
      } catch (err) {
        console.warn('Fallo de red en HomeExplorerPage. Cargando desde IndexedDB...', err);
      }
    }

    const [cLocal, rLocal, hLocal, dLocal, fLocal, oLocal, gLocal] = await Promise.all([
      getCachedData<ComercioListado[]>('comercios_listado_global'),
      getCachedData<Rubro[]>('rubros_global'),
      getCachedData<Record<string, HorarioAtencion[]>>('mapa_horarios_global'),
      getCachedData<Record<string, RangoDelivery[]>>('mapa_delivery_global'),
      getCachedData<ComercioListado>('farmacia_turno_hoy'),
      getCachedData<Oficio[]>('oficios_mapa_global'),
      getCachedData<GuiaUtilItem[]>('guia_util_global'),
    ]);

    if (cLocal) setComercios(cLocal);
    if (rLocal) setRubros(rLocal);
    if (hLocal) setHorarios(hLocal);
    if (dLocal) setDelivery(dLocal);
    if (fLocal) setFarmaciaDeTurno(fLocal);
    if (oLocal) setOficiosMapa(oLocal);
    if (gLocal) setGuiaUtilMapa(gLocal);

    setLoadingComercios(false);
  };

  const solicitarUbicacion = () => {
    if (!('geolocation' in navigator)) {
      alert('La geolocalización no está soportada en este navegador.');
      return;
    }
    if (seguimientoId.current !== null) {
      if (userLocation) setPedidoCentrado((n) => n + 1);
      return;
    }

    setLoadingLoc(true);
    let tuvoUbicacion = false;

    seguimientoId.current = navigator.geolocation.watchPosition(
      (position) => {
        const { latitude: lat, longitude: lng, accuracy, heading } = position.coords;
        setUserLocation({
          lat,
          lng,
          precision: Number.isFinite(accuracy) ? accuracy : null,
          rumbo: heading !== null && Number.isFinite(heading) ? heading : null,
        });
        setLoadingLoc(false);

        if (!tuvoUbicacion) {
          tuvoUbicacion = true;
          obtenerUbicacionGeocodificada(lat, lng)
            .then((ubicacionTexto) => setUserAddress(ubicacionTexto))
            .catch(() => setUserAddress('Ubicación GPS detectada'));
        }
      },
      (error) => {
        if (tuvoUbicacion && error.code !== error.PERMISSION_DENIED) return;

        detenerSeguimiento();
        setLoadingLoc(false);
        switch (error.code) {
          case error.PERMISSION_DENIED:
            alert(
              'Permiso denegado. Si usás iPhone, andá a Ajustes > Privacidad > Localización y asegurate de dar permiso a Safari/navegador.'
            );
            break;
          case error.POSITION_UNAVAILABLE:
            alert('Ubicación no disponible en este momento.');
            break;
          case error.TIMEOUT:
            alert('Se agotó el tiempo de espera para obtener la ubicación.');
            break;
          default:
            alert('No se pudo obtener la geolocalización automática.');
            break;
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 10000,
      }
    );
  };

  useGeocodificarComercios(comercios);

  const filtrarPorRadio = radioKm !== null && userLocation !== null;

  const elegirRadio = (valor: number | null) => {
    setRadioKm(valor);
    if (valor !== null && !userLocation && !loadingLoc) solicitarUbicacion();
  };

  const limpiarFiltrosGuia = () => {
    setSoloGuiaUtil(false);
    setSoloEstacionesServicio(false);
    setSoloClinicas(false);
    setFiltroGuiaRapido('todos');
  };

  const toggleFiltroGuiaRapido = (tipo: Exclude<FiltroGuiaRapido, 'todos'>) => {
    const siguiente = filtroGuiaRapido === tipo ? 'todos' : tipo;
    setSoloGuiaUtil(false);
    setSoloEstacionesServicio(false);
    if (tipo !== 'salud') setSoloClinicas(false);
    setFiltroGuiaRapido(siguiente);

    if (siguiente !== 'todos') {
      setCapaMapa('guia_util');
      setSoloEmprendimientos(false);
    } else if (capaMapa === 'guia_util') {
      setCapaMapa('todos');
    }
  };

  const rubrosEnUso = rubros.filter(
    (r) => r.id === selectedRubro || comercios.some((c) => c.rubro_id === r.id)
  );

  const rubroSeleccionadoObj = rubrosEnUso.find((r) => r.id === selectedRubro) ?? null;

  const cantidadServiciosActivos = [
    soloPeluquerias,
    soloLavaderos,
    soloCobroServicios,
    soloAuxilioMecanico,
    soloEstacionesServicio,
    soloClinicas,
    soloGuiaUtil,
    filtroGuiaRapido !== 'todos',
    momentoComida !== null,
    filtroDietario !== null,
    medioPago !== '',
    soloConOfertas,
    soloMejorPuntaje,
    soloNuevos,
  ].filter(Boolean).length;

  const limpiarServiciosRapidos = () => {
    setSoloPeluquerias(false);
    setSoloLavaderos(false);
    setSoloCobroServicios(false);
    setSoloAuxilioMecanico(false);
    setSoloEstacionesServicio(false);
    setSoloClinicas(false);
    setSoloGuiaUtil(false);
    setFiltroGuiaRapido('todos');
    if (capaMapa === 'guia_util') setCapaMapa('todos');
    setMomentoComida(null);
    setFiltroDietario(null);
    setMedioPago('');
    setSoloConOfertas(false);
    setSoloMejorPuntaje(false);
    setSoloNuevos(false);
  };

  const momentoAhora = momentoArgentina(ahora);

  const filtrosActuales: FiltrosMapa = {
    busqueda: search,
    rubroId: selectedRubro,
    soloAbiertos,
    solo24Hs,
    soloDelivery,
    soloFarmaciasTurno,
    conMomentoDelivery: momentoDelivery !== null,
    medioPago,
    soloConOfertas: soloConOfertas && conOfertas !== null,
    soloMejorPuntaje: soloMejorPuntaje && puntajes !== null,
    soloNuevos,
    soloNocturno,
  };

  const activarOfertas = async () => {
    const nuevo = !soloConOfertas;
    setSoloConOfertas(nuevo);
    if (!nuevo || conOfertas) return;
    setCargandoExtra('ofertas');
    setErrorExtra('');
    try {
      setConOfertas(await pedirComerciosConOfertas());
    } catch {
      setSoloConOfertas(false);
      setErrorExtra('No se pudieron cargar las ofertas. Probá de nuevo.');
    } finally {
      setCargandoExtra(null);
    }
  };

  const activarPuntaje = async () => {
    const nuevo = !soloMejorPuntaje;
    setSoloMejorPuntaje(nuevo);
    if (!nuevo || puntajes) return;
    setCargandoExtra('puntaje');
    setErrorExtra('');
    try {
      setPuntajes(await pedirPuntajes());
    } catch {
      setSoloMejorPuntaje(false);
      setErrorExtra('No se pudieron cargar los puntajes. Probá de nuevo.');
    } finally {
      setCargandoExtra(null);
    }
  };

  const farmaciasTurnoIds = farmaciaDeTurno ? [farmaciaDeTurno.id] : [];
  const whatsappFarmacia = normalizeWhatsAppNumber(farmaciaDeTurno?.whatsapp ?? '');

  const comerciosProcesados = comercios.map((c) => {
    const posicion = posicionDeComercio(c);
    const distancia =
      userLocation && posicion
        ? calcularDistanciaKm(userLocation.lat, userLocation.lng, posicion.lat, posicion.lng)
        : null;
    const estadoAtencion = evaluarEstadoHorario(horarios[c.id] || [], ahora);
    const estadoDelivery = estadoDeliveryDelComercio(
      c,
      delivery[c.id],
      horarios[c.id],
      momentoDelivery?.instante ?? ahora
    );
    return {
      ...c,
      distancia,
      estadoAtencion,
      estadoDelivery,
      horarios: horarios[c.id] || [],
      tieneOfertas: conOfertas?.has(c.id) ?? false,
      puntajeNogoyork: puntajes?.[c.id] ?? null,
    };
  });

  const mostrarInsigniaNuevo =
    comercios.filter((c) => esNuevo(c.created_at, ahora)).length <= comercios.length / 2;

  const filteredComercios = filtrarComerciosMapa(
    comerciosProcesados,
    filtrosActuales,
    farmaciasTurnoIds,
    ahora
  )
    .filter((c) => {
      if (soloEmprendimientos && !c.es_emprendimiento) {
        return false;
      }

      if (filtrarPorRadio && radioKm !== null) {
        if (c.distancia === null || c.distancia > radioKm) {
          return false;
        }
      }

      const servicios = (c.servicios || []).map((s: string) => s.toLowerCase());
      const desc = (c.descripcion_corta || '').toLowerCase();
      const nombreLower = (c.nombre || '').toLowerCase();
      const rubroNombre = (c.rubro?.nombre || '').toLowerCase();

      if (soloCobroServicios) {
        const tieneCobro =
          servicios.some(
            (s: string) =>
              s.includes('rapipago') ||
              s.includes('pago facil') ||
              s.includes('cobro') ||
              s.includes('bapro')
          ) ||
          desc.includes('rapipago') ||
          desc.includes('pago fácil') ||
          desc.includes('cobro de servicios');
        if (!tieneCobro) return false;
      }

      if (soloAuxilioMecanico) {
        const esAuxilio =
          servicios.some(
            (s: string) =>
              s.includes('grúa') ||
              s.includes('auxilio') ||
              s.includes('gomería') ||
              s.includes('taller')
          ) ||
          rubroNombre.includes('gomería') ||
          rubroNombre.includes('taller') ||
          desc.includes('auxilio') ||
          desc.includes('grúa');
        if (!esAuxilio) return false;
      }

      if (soloEstacionesServicio) {
        const esEstacion =
          rubroNombre.includes('estación') ||
          rubroNombre.includes('estacion') ||
          rubroNombre.includes('combustible') ||
          servicios.some(
            (s: string) =>
              s.includes('nafta') ||
              s.includes('combustible') ||
              s.includes('estacion') ||
              s.includes('estación') ||
              s.includes('gasoil')
          ) ||
          desc.includes('estación de servicio') ||
          desc.includes('combustible') ||
          desc.includes('nafta') ||
          desc.includes('ypf') ||
          desc.includes('shell') ||
          desc.includes('axion') ||
          desc.includes('puma') ||
          nombreLower.includes('ypf') ||
          nombreLower.includes('shell') ||
          nombreLower.includes('axion') ||
          nombreLower.includes('puma');
        if (!esEstacion) return false;
      }

      if (soloPeluquerias) {
        const esPelu =
          rubroNombre.includes('peluquer') ||
          rubroNombre.includes('barber') ||
          rubroNombre.includes('estética') ||
          rubroNombre.includes('estetica') ||
          servicios.some(
            (s: string) =>
              s.includes('corte') ||
              s.includes('barba') ||
              s.includes('peluquer') ||
              s.includes('barber')
          ) ||
          desc.includes('peluquer') ||
          desc.includes('barber');
        if (!esPelu) return false;
      }

      if (soloLavaderos) {
        const esLavadero =
          rubroNombre.includes('lavadero') ||
          servicios.some(
            (s: string) =>
              s.includes('lavado de auto') ||
              s.includes('lavado completo') ||
              s.includes('detailing')
          ) ||
          desc.includes('lavadero');
        if (!esLavadero) return false;
      }

      if (soloClinicas || filtroGuiaRapido === 'salud') {
        const esClinica =
          rubroNombre.includes('clínic') ||
          rubroNombre.includes('clinic') ||
          rubroNombre.includes('hospital') ||
          rubroNombre.includes('sanatorio') ||
          rubroNombre.includes('consultorio') ||
          rubroNombre.includes('salud') ||
          rubroNombre.includes('médic') ||
          rubroNombre.includes('medic') ||
          servicios.some(
            (s: string) =>
              s.includes('clínic') ||
              s.includes('clinic') ||
              s.includes('consultorio') ||
              s.includes('médic')
          ) ||
          desc.includes('clínica') ||
          desc.includes('hospital') ||
          desc.includes('sanatorio');
        if (!esClinica) return false;
      }

      if (momentoComida === 'desayuno_merienda') {
        const esDesayuno =
          rubroNombre.includes('panader') ||
          rubroNombre.includes('cafeter') ||
          rubroNombre.includes('confiter') ||
          servicios.some((s: string) => s.includes('desayuno') || s.includes('merienda'));
        if (!esDesayuno) return false;
      }
      if (momentoComida === 'almuerzo_cena') {
        const esComida =
          rubroNombre.includes('pizzer') ||
          rubroNombre.includes('restauran') ||
          rubroNombre.includes('rotiser') ||
          / bar(es)? /.test(rubroNombre) ||
          rubroNombre.includes('comida');
        if (!esComida) return false;
      }

      if (filtroDietario === 'sin_tacc') {
        const tieneSinTacc =
          servicios.some((s: string) => s.includes('tacc') || s.includes('celiaco')) ||
          desc.includes('tacc') ||
          desc.includes('celíaco');
        if (!tieneSinTacc) return false;
      }
      if (filtroDietario === 'vegano') {
        const tieneVegano =
          servicios.some((s: string) => s.includes('vegan')) ||
          desc.includes('vegano') ||
          desc.includes('vegana');
        if (!tieneVegano) return false;
      }
      if (filtroDietario === 'vegetariano') {
        const tieneVeg =
          servicios.some((s: string) => s.includes('vegetari')) ||
          desc.includes('vegetariano') ||
          desc.includes('vegetariana');
        if (!tieneVeg) return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (ordenamiento === 'cercania') {
        if (a.distancia !== null && b.distancia !== null) {
          return a.distancia - b.distancia;
        }
        if (a.distancia !== null) return -1;
        if (b.distancia !== null) return 1;
      }
      return a.nombre.localeCompare(b.nombre);
    });

  const searchLower = search.trim().toLowerCase();

  // Filtros exclusivos de comercios (no incluyen 24 hs, Abierto Ahora ni Noche,
  // que también aplican a Guía Útil y Oficios)
  const hayFiltroSoloComercio =
    soloEmprendimientos ||
    selectedRubro !== '' ||
    soloDelivery ||
    momentoDelivery !== null ||
    soloFarmaciasTurno ||
    soloCobroServicios ||
    soloAuxilioMecanico ||
    soloPeluquerias ||
    soloLavaderos ||
    momentoComida !== null ||
    filtroDietario !== null ||
    medioPago !== '' ||
    soloConOfertas ||
    soloMejorPuntaje ||
    soloNuevos;

  const hayFiltroGuiaEspecifico =
    soloGuiaUtil || soloClinicas || soloEstacionesServicio || filtroGuiaRapido !== 'todos';

  const permitirGuiaUtilEnMapa =
    capaMapa === 'guia_util' ||
    hayFiltroGuiaEspecifico ||
    (capaMapa === 'todos' && !hayFiltroSoloComercio);

  const permitirOficiosEnMapa =
    capaMapa === 'oficios' ||
    (!hayFiltroGuiaEspecifico && !hayFiltroSoloComercio && capaMapa === 'todos');

  const oficiosFiltradosMapa = permitirOficiosEnMapa
    ? oficiosMapa
        .map((o) => {
          const distancia =
            userLocation && typeof o.latitud === 'number' && typeof o.longitud === 'number'
              ? calcularDistanciaKm(userLocation.lat, userLocation.lng, o.latitud, o.longitud)
              : null;
          return { ...o, distancia };
        })
        .filter((o) => {
          if (solo24Hs && !oficioEs24Hs(o)) return false;
          if (soloAbiertos && !oficioEstaAbiertoAhora(o)) return false;
          if (soloNocturno && !oficioEsNocturno(o)) return false;

          if (
            searchLower &&
            !o.nombre.toLowerCase().includes(searchLower) &&
            !o.oficio_rubro.toLowerCase().includes(searchLower) &&
            !(o.zona_cobertura || '').toLowerCase().includes(searchLower)
          ) {
            return false;
          }
          if (filtrarPorRadio && radioKm !== null) {
            if (o.distancia === null || o.distancia > radioKm) return false;
          }
          return true;
        })
    : [];

  const guiaUtilFiltradaMapa = permitirGuiaUtilEnMapa
    ? guiaUtilMapa
        .map((g) => {
          const distancia =
            userLocation && typeof g.latitud === 'number' && typeof g.longitud === 'number'
              ? calcularDistanciaKm(userLocation.lat, userLocation.lng, g.latitud, g.longitud)
              : null;
          return { ...g, distancia };
        })
        .filter((g) => {
          if (solo24Hs && !guiaItemEs24Hs(g)) return false;
          if (soloAbiertos && !guiaItemEstaAbiertoAhora(g, ahora)) return false;
          if (soloNocturno && !guiaItemEsNocturno(g)) return false;

          const cat = (g.categoria || '').toLowerCase();
          const nom = (g.nombre || '').toLowerCase();
          const descGuia = ((g as { descripcion?: string | null }).descripcion || '').toLowerCase();

          if (soloEstacionesServicio) {
            const esEstacionGuia =
              cat.includes('estación') ||
              cat.includes('estacion') ||
              cat.includes('combustible') ||
              nom.includes('ypf') ||
              nom.includes('shell') ||
              nom.includes('axion') ||
              nom.includes('puma') ||
              descGuia.includes('estación de servicio') ||
              descGuia.includes('combustible') ||
              descGuia.includes('nafta') ||
              descGuia.includes('gasoil');
            if (!esEstacionGuia) return false;
          }

          if (filtroGuiaRapido === 'policia') {
            if (
              !cat.includes('polic') &&
              !nom.includes('polic') &&
              !nom.includes('comisar') &&
              !nom.includes('jefatura')
            ) {
              return false;
            }
          }

          if (filtroGuiaRapido === 'bomberos') {
            if (!cat.includes('bombero') && !nom.includes('bombero')) {
              return false;
            }
          }

          if (soloClinicas || filtroGuiaRapido === 'salud') {
            if (
              !cat.includes('clínic') &&
              !cat.includes('clinic') &&
              !cat.includes('hospital') &&
              !cat.includes('sanatorio') &&
              !cat.includes('consultorio') &&
              !cat.includes('salud') &&
              !nom.includes('hospital') &&
              !nom.includes('sanatorio') &&
              !nom.includes('clínica') &&
              !nom.includes('clinica') &&
              !nom.includes('caps')
            ) {
              return false;
            }
          }

          if (
            searchLower &&
            !g.nombre.toLowerCase().includes(searchLower) &&
            !g.categoria.toLowerCase().includes(searchLower) &&
            !g.direccion.toLowerCase().includes(searchLower)
          ) {
            return false;
          }
          if (filtrarPorRadio && radioKm !== null) {
            if (g.distancia === null || g.distancia > radioKm) return false;
          }
          return true;
        })
    : [];

  const totalEmprendimientosActivos = comercios.filter((c) => Boolean(c.es_emprendimiento)).length;
  const comerciosSoloLocales = filteredComercios.filter((c) => !c.es_emprendimiento);
  const emprendimientosFiltrados = filteredComercios.filter((c) => Boolean(c.es_emprendimiento));

  const ocultarComerciosPorGuia =
    soloGuiaUtil || filtroGuiaRapido === 'policia' || filtroGuiaRapido === 'bomberos';

  const comerciosParaMapa = ocultarComerciosPorGuia
    ? []
    : filtroGuiaRapido === 'salud'
    ? filteredComercios
    : capaMapa === 'todos'
    ? filteredComercios
    : capaMapa === 'comercios'
    ? comerciosSoloLocales
    : capaMapa === 'emprendimientos'
    ? emprendimientosFiltrados
    : [];

  const guiaUtilConPinCount = guiaUtilFiltradaMapa.filter(
    (g) => typeof g.latitud === 'number' && typeof g.longitud === 'number'
  ).length;

  const oficiosConPinCount = oficiosFiltradosMapa.filter(
    (o) => typeof o.latitud === 'number' && typeof o.longitud === 'number'
  ).length;

  type ItemListadoUnificado =
    | {
        tipo: 'comercio';
        id: string;
        nombre: string;
        distancia: number | null;
        data: (typeof comerciosParaMapa)[number];
      }
    | {
        tipo: 'oficio';
        id: string;
        nombre: string;
        distancia: number | null;
        data: (typeof oficiosFiltradosMapa)[number];
      }
    | {
        tipo: 'guia';
        id: string;
        nombre: string;
        distancia: number | null;
        data: (typeof guiaUtilFiltradaMapa)[number];
      };

  const itemsParaListado: ItemListadoUnificado[] = [
    ...comerciosParaMapa.map((c) => ({
      tipo: 'comercio' as const,
      id: `comercio-${c.id}`,
      nombre: c.nombre,
      distancia: c.distancia,
      data: c,
    })),
    ...oficiosFiltradosMapa.map((o) => ({
      tipo: 'oficio' as const,
      id: `oficio-${o.id}`,
      nombre: o.nombre,
      distancia: o.distancia,
      data: o,
    })),
    ...guiaUtilFiltradaMapa.map((g) => ({
      tipo: 'guia' as const,
      id: `guia-${g.id}`,
      nombre: g.nombre,
      distancia: g.distancia,
      data: g,
    })),
  ].sort((a, b) => {
    if (ordenamiento === 'cercania') {
      if (a.distancia !== null && b.distancia !== null) {
        return a.distancia - b.distancia;
      }
      if (a.distancia !== null) return -1;
      if (b.distancia !== null) return 1;
    }
    return a.nombre.localeCompare(b.nombre);
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 animate-in fade-in duration-300">
      <GuiaUtilModal
        isOpen={modalGuiaUtilOpen}
        initialItem={guiaUtilSeleccionada}
        onOpenFromUrl={() => setModalGuiaUtilOpen(true)}
        onClose={() => {
          setModalGuiaUtilOpen(false);
          setGuiaUtilSeleccionada(null);
        }}
      />

      <MarquesinaAvisos />

      {farmaciaDeTurno && (
        <div className="bg-gradient-to-r from-red-600 via-rose-600 to-blue-700 rounded-3xl p-4 sm:p-5 text-white shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-rose-400/30">
          <div className="flex items-center gap-3.5">
            <div className="p-3 bg-white/20 rounded-2xl backdrop-blur-md text-white shrink-0 shadow-inner">
              <HeartPulse className="w-7 h-7 animate-pulse text-rose-200" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 bg-white/20 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase backdrop-blur-md text-rose-100">
                🏥 Farmacia de Turno Hoy en Nogoyá
              </div>
              <h2 className="text-lg sm:text-xl font-black mt-0.5">{farmaciaDeTurno.nombre}</h2>
              <p className="text-xs text-rose-100 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-rose-200" />{' '}
                {farmaciaDeTurno.direccion || 'Nogoyá, Entre Ríos'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/20">
            {whatsappFarmacia.isValid && (
              <a
                href={buildWhatsAppUrl(whatsappFarmacia.normalized, '')}
                target="_blank"
                rel="noreferrer"
                className="flex-1 sm:flex-none px-3.5 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md transition"
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </a>
            )}

            <Link
              to={`/comercio/${farmaciaDeTurno.slug}`}
              className="flex-1 sm:flex-none px-4 py-2 bg-white text-rose-700 hover:bg-rose-50 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-md transition"
            >
              Ver Ficha <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}

      {/* BANNER PRINCIPAL CON UBICACIÓN DINÁMICA */}
      <div className="bg-gradient-to-r from-brand-600 to-emerald-700 rounded-3xl p-6 text-white shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-5">
        <div className="space-y-2">
          <div>
            <h1 className="text-lg sm:text-xl font-black leading-snug">
              {soloEmprendimientos
                ? 'Emprendedores en Nogoyá'
                : 'NOGOYORK: mapa, guía útil y comercios de Nogoyá'}
            </h1>
            {!soloEmprendimientos && (
              <p className="text-xs sm:text-sm text-emerald-50/95 mt-1">
                Encontrá dónde comprar, qué hacer en Nogoyá, ofertas, oficios, emprendimientos y farmacias de turno.
              </p>
            )}
          </div>

          <div className="py-0.5">
            <WidgetClima />
          </div>

          <p className="text-xs text-brand-100 flex items-center gap-1">
            <LocateFixed className="w-3.5 h-3.5" /> Ubicación:{' '}
            <strong className="text-white">{userAddress}</strong>
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 w-full md:w-auto shrink-0 items-stretch">
          <a
            href="https://wa.me/5493435451818?text=Hola!%20Quiero%20sumar%20mi%20comercio%20a%20NOGOYORK"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-2xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-md transition active:scale-95 border border-amber-400/40 text-center leading-tight min-h-[44px]"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>Sumar mi Comercio</span>
          </a>

          <button
            onClick={() => {
              setGuiaUtilSeleccionada(null);
              setModalGuiaUtilOpen(true);
            }}
            className="px-3 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition active:scale-95 border border-sky-400/30 text-center leading-tight min-h-[44px]"
          >
            <Info className="w-4 h-4 shrink-0" />
            <span>Guía Útil</span>
          </button>

          <button
            onClick={solicitarUbicacion}
            disabled={loadingLoc}
            className="px-3 py-2.5 bg-white text-brand-700 hover:bg-brand-50 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition text-center leading-tight min-h-[44px]"
          >
            <Navigation className="w-4 h-4 shrink-0" />
            <span>
              {loadingLoc
                ? 'Obteniendo...'
                : userLocation
                ? 'Centrar Ubicación'
                : 'Usar Mi Ubicación'}
            </span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 pt-4 pb-3 space-y-3">
        {/* BUSCADOR INTELIGENTE EN VIVO */}
        <div className="px-4">
          <SmartSearch
            comercios={comercios}
            rubros={rubros}
            searchQuery={search}
            onSearchChange={setSearch}
            onSelectRubro={(rubroId) => {
              if (rubroId) limpiarFiltrosGuia();
              setSelectedRubro(rubroId);
            }}
          />
        </div>

        {/* BARRA DE DISTANCIA Y ORDENAMIENTO */}
        <div className="px-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1 bg-gray-50 dark:bg-gray-900 p-1 rounded-xl border border-gray-200 dark:border-gray-700 max-w-full overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            <span className="text-gray-500 font-bold px-1.5 flex items-center gap-1 text-[11px] shrink-0">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Radio:
            </span>
            {[
              { label: 'Todo', val: null },
              { label: '500m', val: 0.5 },
              { label: '1km', val: 1 },
              { label: '3km', val: 3 },
              { label: '5km', val: 5 },
            ].map((r) => (
              <button
                key={r.label}
                onClick={() => elegirRadio(r.val)}
                className={`px-2 py-1 rounded-lg font-bold transition text-[11px] shrink-0 ${
                  radioKm === r.val
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Ordenar resultados"
            value={ordenamiento}
            onChange={(e) => {
              const valor = e.target.value as 'cercania' | 'nombre';
              setOrdenamiento(valor);
              if (valor === 'cercania' && !userLocation && !loadingLoc) solicitarUbicacion();
            }}
            className="bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-700 rounded-xl px-3 py-1.5 font-bold text-xs focus:ring-2 focus:ring-brand-500 focus:outline-none shrink-0"
          >
            <option value="cercania">Ordenar por Cercanía</option>
            <option value="nombre">Ordenar por Nombre</option>
          </select>
        </div>

        {!userLocation && (radioKm !== null || ordenamiento === 'cercania') && (
          <p
            className="px-4 text-[11px] text-gray-500 dark:text-gray-400 flex flex-wrap items-center gap-1"
            role="status"
          >
            <LocateFixed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {loadingLoc ? (
              'Buscando tu ubicación para medir las distancias...'
            ) : (
              <>
                Para filtrar y ordenar por cercanía necesitamos tu ubicación.
                <button
                  onClick={solicitarUbicacion}
                  className="font-bold text-brand-600 hover:underline"
                >
                  Activarla
                </button>
              </>
            )}
          </p>
        )}

        <div className="pt-3 border-t border-gray-100 dark:border-gray-700/60 w-full space-y-2.5">
          <div className="px-4 space-y-2.5">
            {/* ABIERTO AHORA, 24 HS, NOCHE Y DELIVERY */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  const proximo = !soloAbiertos;
                  setSoloAbiertos(proximo);
                }}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                  soloAbiertos
                    ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-400'
                    : 'bg-gray-100 dark:bg-gray-700/80 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                <Clock className="w-3.5 h-3.5" /> Abierto Ahora
              </button>

              <button
                type="button"
                onClick={() => {
                  const proximo = !solo24Hs;
                  setSolo24Hs(proximo);
                }}
                aria-pressed={solo24Hs}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                  solo24Hs
                    ? 'bg-teal-600 text-white shadow-sm ring-2 ring-teal-400'
                    : 'bg-gray-100 dark:bg-gray-700/80 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-teal-500" /> 24 hs
              </button>

              <button
                onClick={() => {
                  const proximo = !soloNocturno;
                  setSoloNocturno(proximo);
                }}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                  soloNocturno
                    ? 'bg-indigo-900 text-white shadow-sm ring-2 ring-indigo-400'
                    : 'bg-gray-100 dark:bg-gray-700/80 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                <Moon className="w-3.5 h-3.5 text-indigo-400" /> Noche (20hs+)
              </button>

              <FiltroDeliveryBotonPrincipal
                activo={soloDelivery}
                onCambiarActivo={(activo) => {
                  if (activo) limpiarFiltrosGuia();
                  setSoloDelivery(activo);
                  if (!activo) setMomentoDelivery(null);
                }}
                elegido={momentoDelivery}
              />
            </div>

            <div>
              <FiltroDeliveryBotonConsulta
                activo={soloDelivery}
                onCambiarActivo={(activo) => {
                  if (activo) limpiarFiltrosGuia();
                  setSoloDelivery(activo);
                }}
                elegido={momentoDelivery}
                onElegir={(m) => {
                  if (m) limpiarFiltrosGuia();
                  setMomentoDelivery(m);
                }}
                minutosAhora={momentoAhora.minutos}
              />
            </div>

            {/* BARRA COMPACTA: SERVICIOS RÁPIDOS + RUBROS + EMPRENDEDORES + FARMACIA + POLICÍA + HOSPITAL + BOMBEROS + OFICIOS */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-gray-100 dark:border-gray-700/60">
              <button
                type="button"
                onClick={() => setPanelAbierto(panelAbierto === 'servicios' ? null : 'servicios')}
                aria-expanded={panelAbierto === 'servicios'}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5 shrink-0 ${
                  cantidadServiciosActivos > 0 || panelAbierto === 'servicios'
                    ? 'bg-brand-600 text-white shadow-sm ring-2 ring-brand-400/50'
                    : 'bg-gray-100 dark:bg-gray-700/80 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Servicios Rápidos</span>
                {cantidadServiciosActivos > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-white text-brand-700 text-[10px] font-extrabold">
                    {cantidadServiciosActivos}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    panelAbierto === 'servicios' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => setPanelAbierto(panelAbierto === 'rubros' ? null : 'rubros')}
                aria-expanded={panelAbierto === 'rubros'}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition inline-flex items-center gap-1.5 shrink-0 ${
                  selectedRubro !== '' || panelAbierto === 'rubros'
                    ? 'bg-brand-600 text-white shadow-sm ring-2 ring-brand-400/50'
                    : 'bg-gray-100 dark:bg-gray-700/80 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>
                  {rubroSeleccionadoObj ? `Rubro: ${rubroSeleccionadoObj.nombre}` : 'Rubros'}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    panelAbierto === 'rubros' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* FILTRO EMPRENDEDORES */}
              <button
                type="button"
                onClick={() => {
                  const proximo = !soloEmprendimientos;
                  if (proximo) limpiarFiltrosGuia();
                  setSoloEmprendimientos(proximo);
                  setCapaMapa(proximo ? 'emprendimientos' : 'todos');
                }}
                aria-pressed={soloEmprendimientos}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                  soloEmprendimientos
                    ? 'bg-purple-600 text-white shadow-sm ring-2 ring-purple-400'
                    : 'bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-200 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/50'
                }`}
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>Emprendedores</span>
                {totalEmprendimientosActivos > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      soloEmprendimientos
                        ? 'bg-white text-purple-700'
                        : 'bg-purple-200/80 dark:bg-purple-900 text-purple-800 dark:text-purple-200'
                    }`}
                  >
                    {totalEmprendimientosActivos}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const proximo = !soloFarmaciasTurno;
                  if (proximo) limpiarFiltrosGuia();
                  setSoloFarmaciasTurno(proximo);
                }}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                  soloFarmaciasTurno
                    ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-400'
                    : 'bg-gray-100 dark:bg-gray-700/80 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
                }`}
              >
                <HeartPulse className="w-3.5 h-3.5" /> Farmacia de Turno
              </button>

              <button
                type="button"
                onClick={() => toggleFiltroGuiaRapido('policia')}
                aria-pressed={filtroGuiaRapido === 'policia'}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                  filtroGuiaRapido === 'policia'
                    ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-400'
                    : 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/50'
                }`}
              >
                <Shield className="w-3.5 h-3.5" /> Policía
              </button>

              <button
                type="button"
                onClick={() => toggleFiltroGuiaRapido('salud')}
                aria-pressed={filtroGuiaRapido === 'salud'}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                  filtroGuiaRapido === 'salud'
                    ? 'bg-cyan-600 text-white shadow-sm ring-2 ring-cyan-400'
                    : 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-200 border border-cyan-200 dark:border-cyan-800 hover:bg-cyan-100 dark:hover:bg-cyan-900/50'
                }`}
              >
                <Stethoscope className="w-3.5 h-3.5" /> Hospital / Clínica
              </button>

              <button
                type="button"
                onClick={() => toggleFiltroGuiaRapido('bomberos')}
                aria-pressed={filtroGuiaRapido === 'bomberos'}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                  filtroGuiaRapido === 'bomberos'
                    ? 'bg-red-600 text-white shadow-sm ring-2 ring-red-400'
                    : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50'
                }`}
              >
                <Flame className="w-3.5 h-3.5" /> Bomberos
              </button>

              <Link
                to="/oficios"
                className="px-3.5 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50"
              >
                <Hammer className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" /> Oficios →
              </Link>
            </div>

            {/* DESPLEGABLE 1: SERVICIOS RÁPIDOS */}
            {panelAbierto === 'servicios' && (
              <div className="p-3.5 bg-gray-50 dark:bg-gray-900/80 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-3 animate-in fade-in duration-150">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Filtrar por servicio u opción
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setGuiaUtilSeleccionada(null);
                        setModalGuiaUtilOpen(true);
                      }}
                      className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                    >
                      Ver listado Guía Útil →
                    </button>
                    {cantidadServiciosActivos > 0 && (
                      <button
                        type="button"
                        onClick={limpiarServiciosRapidos}
                        className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                      >
                        <X className="w-3 h-3" /> Limpiar ({cantidadServiciosActivos})
                      </button>
                    )}
                  </div>
                </div>

                {/* Turnos, Salud y Servicios Rápidos */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const proximo = !soloClinicas;
                      setSoloGuiaUtil(false);
                      setSoloEstacionesServicio(false);
                      setFiltroGuiaRapido('todos');
                      setSoloClinicas(proximo);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                      soloClinicas
                        ? 'bg-cyan-600 text-white shadow-sm ring-2 ring-cyan-400'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Stethoscope className="w-3.5 h-3.5" /> Clínicas & Hospitales
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const proximo = !soloGuiaUtil;
                      setSoloEstacionesServicio(false);
                      setSoloClinicas(false);
                      setFiltroGuiaRapido('todos');
                      setSoloGuiaUtil(proximo);
                      if (proximo) setCapaMapa('guia_util');
                      else if (capaMapa === 'guia_util') setCapaMapa('todos');
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                      soloGuiaUtil
                        ? 'bg-sky-600 text-white shadow-sm ring-2 ring-sky-400'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Info className="w-3.5 h-3.5" /> Guía Útil
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const proximo = !soloPeluquerias;
                      if (proximo) limpiarFiltrosGuia();
                      setSoloPeluquerias(proximo);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                      soloPeluquerias
                        ? 'bg-purple-600 text-white shadow-sm ring-2 ring-purple-400'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Scissors className="w-3.5 h-3.5" /> Peluquerías & Barberías
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const proximo = !soloLavaderos;
                      if (proximo) limpiarFiltrosGuia();
                      setSoloLavaderos(proximo);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                      soloLavaderos
                        ? 'bg-cyan-600 text-white shadow-sm ring-2 ring-cyan-400'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Car className="w-3.5 h-3.5" /> Lavaderos
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const proximo = !soloCobroServicios;
                      if (proximo) limpiarFiltrosGuia();
                      setSoloCobroServicios(proximo);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                      soloCobroServicios
                        ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-400'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" /> Rapipago / Pago Fácil
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const proximo = !soloAuxilioMecanico;
                      if (proximo) limpiarFiltrosGuia();
                      setSoloAuxilioMecanico(proximo);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                      soloAuxilioMecanico
                        ? 'bg-red-600 text-white shadow-sm ring-2 ring-red-400'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" /> Grúas & Gomerías
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const proximo = !soloEstacionesServicio;
                      setSoloGuiaUtil(false);
                      setSoloClinicas(false);
                      setFiltroGuiaRapido('todos');
                      setSoloEstacionesServicio(proximo);
                    }}
                    className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                      soloEstacionesServicio
                        ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-400'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <Fuel className="w-3.5 h-3.5" /> Estaciones de Servicio
                  </button>
                </div>

                {/* Gastronomía & Dietas */}
                <div className="space-y-1 pt-2 border-t border-gray-200/70 dark:border-gray-700/70">
                  <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block">
                    Gastronomía & Dietas:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const proximo =
                          momentoComida === 'desayuno_merienda' ? null : 'desayuno_merienda';
                        if (proximo) limpiarFiltrosGuia();
                        setMomentoComida(proximo);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                        momentoComida === 'desayuno_merienda'
                          ? 'bg-amber-500 text-white shadow-sm ring-2 ring-amber-300'
                          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <Coffee className="w-3.5 h-3.5" /> Desayunos & Meriendas
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const proximo =
                          momentoComida === 'almuerzo_cena' ? null : 'almuerzo_cena';
                        if (proximo) limpiarFiltrosGuia();
                        setMomentoComida(proximo);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                        momentoComida === 'almuerzo_cena'
                          ? 'bg-orange-600 text-white shadow-sm ring-2 ring-orange-400'
                          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <UtensilsCrossed className="w-3.5 h-3.5" /> Almuerzo & Cena
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const proximo = filtroDietario === 'sin_tacc' ? null : 'sin_tacc';
                        if (proximo) limpiarFiltrosGuia();
                        setFiltroDietario(proximo);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                        filtroDietario === 'sin_tacc'
                          ? 'bg-teal-600 text-white shadow-sm ring-2 ring-teal-300'
                          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <Wheat className="w-3.5 h-3.5" /> Sin TACC
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const proximo = filtroDietario === 'vegano' ? null : 'vegano';
                        if (proximo) limpiarFiltrosGuia();
                        setFiltroDietario(proximo);
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                        filtroDietario === 'vegano'
                          ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-300'
                          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <Salad className="w-3.5 h-3.5" /> Vegano / Vegetariano
                    </button>
                  </div>
                </div>

                {/* Medio de Pago y Destacados */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-200/70 dark:border-gray-700/70">
                  {[
                    { id: 'efectivo', label: 'Efectivo', icon: Banknote },
                    { id: 'transferencia', label: 'Transferencia', icon: Building2 },
                  ].map((mp) => {
                    const Icon = mp.icon;
                    const activo = medioPago === mp.id;
                    return (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => {
                          if (!activo) limpiarFiltrosGuia();
                          setMedioPago(activo ? '' : mp.id);
                        }}
                        className={`px-3 py-1.5 text-xs font-bold rounded-xl transition shrink-0 inline-flex items-center gap-1.5 border ${
                          activo
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-400/50'
                            : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        {mp.label}
                      </button>
                    );
                  })}

                  {[
                    {
                      activo: soloConOfertas,
                      alTocar: async () => {
                        if (!soloConOfertas) limpiarFiltrosGuia();
                        await activarOfertas();
                      },
                      Icono: Tag,
                      texto: cargandoExtra === 'ofertas' ? 'Buscando ofertas…' : 'Con ofertas',
                      clase: 'bg-amber-500 ring-amber-300',
                      titulo: 'Comercios con ofertas o novedades vigentes hoy',
                    },
                    {
                      activo: soloMejorPuntaje,
                      alTocar: async () => {
                        if (!soloMejorPuntaje) limpiarFiltrosGuia();
                        await activarPuntaje();
                      },
                      Icono: Star,
                      texto:
                        cargandoExtra === 'puntaje' ? 'Calculando…' : `${PUNTAJE_MINIMO}★ o más`,
                      clase: 'bg-yellow-500 ring-yellow-300',
                      titulo: `Puntaje de ${PUNTAJE_MINIMO} estrellas o más, con al menos ${RESENAS_MINIMAS} reseñas`,
                    },
                    {
                      activo: soloNuevos,
                      alTocar: () => {
                        if (!soloNuevos) limpiarFiltrosGuia();
                        setSoloNuevos(!soloNuevos);
                      },
                      Icono: Sparkles,
                      texto: 'Nuevos',
                      clase: 'bg-violet-600 ring-violet-300',
                      titulo: `Se sumaron a NOGOYORK en los últimos ${DIAS_NUEVO} días`,
                    },
                  ].map(({ activo, alTocar, Icono, texto, clase, titulo }) => (
                    <button
                      key={titulo}
                      type="button"
                      onClick={() => void alTocar()}
                      aria-pressed={activo}
                      title={titulo}
                      className={`px-3 py-1.5 text-xs font-bold rounded-xl transition flex items-center gap-1.5 shrink-0 ${
                        activo
                          ? `${clase} text-white shadow-sm ring-2`
                          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <Icono className="w-3.5 h-3.5" aria-hidden="true" /> {texto}
                    </button>
                  ))}
                </div>

                {errorExtra && (
                  <p
                    role="alert"
                    className="text-[11px] font-semibold text-red-600 dark:text-red-400"
                  >
                    {errorExtra}
                  </p>
                )}
              </div>
            )}

            {/* DESPLEGABLE 2: RUBROS */}
            {panelAbierto === 'rubros' && (
              <div className="p-3.5 bg-gray-50 dark:bg-gray-900/80 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-2.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Elegí un rubro comercial
                  </span>
                  {selectedRubro !== '' && (
                    <button
                      type="button"
                      onClick={() => setSelectedRubro('')}
                      className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1"
                    >
                      <X className="w-3 h-3" /> Ver todos
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRubro('');
                      setPanelAbierto(null);
                    }}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition shrink-0 ${
                      selectedRubro === ''
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    Todos los Rubros
                  </button>

                  {rubrosEnUso.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        const proximo = selectedRubro === r.id ? '' : r.id;
                        if (proximo) limpiarFiltrosGuia();
                        setSelectedRubro(proximo);
                        setPanelAbierto(null);
                      }}
                      className={`px-3.5 py-1.5 text-xs font-bold rounded-xl transition shrink-0 inline-flex items-center gap-1.5 ${
                        selectedRubro === r.id
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <InsigniaRubro
                        rubro={r}
                        className={selectedRubro === r.id ? 'ring-2 ring-white/70' : ''}
                      />
                      {r.nombre}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SELECTOR DE CAPAS DEL MAPA */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-gray-500 dark:text-gray-400">Ver en el mapa:</span>
        {[
          { id: 'todos', label: 'Todo', color: 'bg-brand-600 text-white' },
          {
            id: 'comercios',
            label: `Comercios (${comerciosSoloLocales.length})`,
            color: 'bg-emerald-600 text-white',
          },
          {
            id: 'emprendimientos',
            label: `Emprendedores (${emprendimientosFiltrados.length})`,
            color: 'bg-purple-600 text-white',
          },
          {
            id: 'oficios',
            label: `Oficios (${oficiosConPinCount})`,
            color: 'bg-amber-600 text-white',
          },
          {
            id: 'guia_util',
            label: `Guía Útil (${guiaUtilConPinCount})`,
            color: 'bg-sky-600 text-white',
          },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => {
              const nuevaCapa = chip.id as
                | 'todos'
                | 'comercios'
                | 'emprendimientos'
                | 'oficios'
                | 'guia_util';
              setCapaMapa(nuevaCapa);
              setSoloEmprendimientos(nuevaCapa === 'emprendimientos');
              if (nuevaCapa !== 'guia_util') {
                limpiarFiltrosGuia();
              }
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold transition ${
              capaMapa === chip.id
                ? `${chip.color} shadow-sm`
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:h-[600px]">
        <div className="lg:col-span-2 h-[350px] lg:h-full rounded-2xl overflow-hidden border dark:border-gray-700">
          <Suspense
            fallback={
              <div
                className="w-full h-full bg-gray-100 dark:bg-gray-800 animate-pulse"
                aria-hidden="true"
              />
            }
          >
            <InteractiveMap
              comercios={comerciosParaMapa}
              oficios={oficiosFiltradosMapa}
              guiaUtil={guiaUtilFiltradaMapa}
              onVerFichaGuiaUtil={(item) => {
                setGuiaUtilSeleccionada(item);
                setModalGuiaUtilOpen(true);
              }}
              userLocation={userLocation}
              onSolicitarUbicacion={solicitarUbicacion}
              buscandoUbicacion={loadingLoc}
              pedidoCentrado={pedidoCentrado}
              radioKm={filtrarPorRadio ? radioKm : null}
            />
          </Suspense>
        </div>

        <div className="overflow-y-auto space-y-3 max-h-[500px] lg:max-h-full pr-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {loadingComercios ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-3 animate-pulse"
                >
                  <div className="flex justify-between items-start">
                    <div className="space-y-2 w-2/3">
                      <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded w-full"></div>
                      <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/2"></div>
                    </div>
                    <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded-full w-12"></div>
                  </div>
                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-5/6"></div>
                  <div className="pt-2 border-t dark:border-gray-700 flex justify-between">
                    <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/3"></div>
                    <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded w-1/4"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : itemsParaListado.length === 0 ? (
            <div className="text-center py-12 text-gray-500 space-y-2">
              <Store className="w-10 h-10 mx-auto opacity-40" />
              <p className="text-sm font-semibold">
                {soloEmprendimientos
                  ? 'No se encontraron emprendimientos con esos filtros'
                  : solo24Hs
                  ? 'No se encontraron resultados de 24 hs con esos filtros'
                  : soloAbiertos
                  ? 'No hay lugares abiertos en este momento con esos filtros'
                  : soloNocturno
                  ? 'No hay lugares con atención nocturna (20hs+) cargados'
                  : soloDelivery && momentoDelivery
                  ? `Ningún comercio tiene delivery ${textoMomentoElegido(
                      momentoDelivery,
                      hoyArgentina()
                    )}`
                  : soloDelivery
                  ? 'No hay comercios con delivery disponible (o lo pausaron por ahora)'
                  : soloFarmaciasTurno
                  ? 'No hay farmacias de turno registradas para hoy'
                  : soloConOfertas && conOfertas
                  ? 'Ningún comercio con esos filtros tiene ofertas vigentes hoy'
                  : soloMejorPuntaje && puntajes
                  ? `Ningún comercio con esos filtros tiene ${PUNTAJE_MINIMO}★ o más (con al menos ${RESENAS_MINIMAS} reseñas)`
                  : soloNuevos
                  ? `No se sumaron comercios con esos filtros en los últimos ${DIAS_NUEVO} días`
                  : 'No se encontraron resultados con esos filtros'}
              </p>
              {(soloGuiaUtil || filtroGuiaRapido !== 'todos') && (
                <button
                  type="button"
                  onClick={() => {
                    setGuiaUtilSeleccionada(null);
                    setModalGuiaUtilOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition"
                >
                  <Info className="w-3.5 h-3.5" /> Abrir listado completo de Guía Útil
                </button>
              )}
            </div>
          ) : (
            itemsParaListado.map((item) => {
              if (item.tipo === 'oficio') {
                const oficio = item.data;
                const waOficio = normalizeWhatsAppNumber(oficio.whatsapp ?? '');
                const es24 = oficioEs24Hs(oficio);

                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-amber-200/80 dark:border-amber-900/60 shadow-sm hover:border-amber-500 transition space-y-2"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                          <span>{oficio.nombre}</span>
                        </h3>
                        <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200 inline-flex items-center gap-1 font-extrabold">
                            <Hammer className="w-2.5 h-2.5" /> Oficio
                          </span>
                          <span>{oficio.oficio_rubro}</span>
                        </span>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {es24 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
                            Urgencias 24 hs
                          </span>
                        )}
                        {oficio.distancia !== null && (
                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 font-mono bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded-md">
                            {formatearDistanciaTexto(oficio.distancia)}
                          </span>
                        )}
                      </div>
                    </div>

                    {oficio.descripcion_corta && (
                      <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">
                        {oficio.descripcion_corta}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t dark:border-gray-700 gap-2">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        {oficio.zona_cobertura || 'Nogoyá'}
                      </span>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {waOficio.isValid && (
                          <a
                            href={buildWhatsAppUrl(waOficio.normalized, '')}
                            target="_blank"
                            rel="noreferrer"
                            className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                        )}
                        <Link
                          to="/oficios"
                          className="text-amber-600 dark:text-amber-400 font-bold hover:underline"
                        >
                          Ver Oficios →
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              }

              if (item.tipo === 'guia') {
                const guia = item.data;
                const extra = guia as GuiaUtilItem & {
                  horario_texto?: string | null;
                  descripcion?: string | null;
                };
                const es24 = guiaItemEs24Hs(guia);

                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-sky-200/80 dark:border-sky-900/60 shadow-sm hover:border-sky-500 transition space-y-2"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                          <span>{guia.nombre}</span>
                        </h3>
                        <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300 inline-flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200 inline-flex items-center gap-1 font-extrabold">
                            <Info className="w-2.5 h-2.5" /> Guía Útil
                          </span>
                          <span>{guia.categoria}</span>
                        </span>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {(es24 || guia.urgencia) && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
                            {es24 ? '24 hs' : 'Guardia / Urgencia'}
                          </span>
                        )}
                        {guia.distancia !== null && (
                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 font-mono bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded-md">
                            {formatearDistanciaTexto(guia.distancia)}
                          </span>
                        )}
                      </div>
                    </div>

                    {(extra.descripcion || extra.horario_texto) && (
                      <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">
                        {extra.descripcion || extra.horario_texto}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t dark:border-gray-700 gap-2">
                      <span className="flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        {guia.direccion || 'Nogoyá'}
                      </span>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {guia.telefono && (
                          <a
                            href={`tel:${guia.telefono.replace(/\s+/g, '')}`}
                            className="text-gray-600 dark:text-gray-300 font-bold hover:underline inline-flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3" /> {guia.telefono}
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setGuiaUtilSeleccionada(guia);
                            setModalGuiaUtilOpen(true);
                          }}
                          className="text-sky-600 dark:text-sky-400 font-bold hover:underline"
                        >
                          Ver Ficha →
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              const comercio = item.data;

              return (
                <div
                  key={item.id}
                  className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm hover:border-brand-500 transition space-y-2"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                        <span>{comercio.nombre}</span>
                        <span title="Verificado" className="inline-flex items-center">
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                        </span>
                      </h3>
                      <span className="text-[11px] font-bold text-brand-600 inline-flex items-center gap-1.5 flex-wrap mt-0.5">
                        <InsigniaRubro rubro={comercio.rubro} />
                        {comercio.rubro?.nombre || 'General'}
                        {comercio.es_emprendimiento && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-200 inline-flex items-center gap-1 font-extrabold">
                            <Rocket className="w-2.5 h-2.5" /> Emprendimiento
                          </span>
                        )}
                        {comercio.puntajeNogoyork?.puntaje != null && (
                          <span
                            className="text-amber-600 dark:text-amber-400"
                            title={`${comercio.puntajeNogoyork.total} reseñas`}
                          >
                            ★ {formatearPuntaje(comercio.puntajeNogoyork.puntaje)} (
                            {comercio.puntajeNogoyork.total})
                          </span>
                        )}
                        {comercio.tieneOfertas && (
                          <span className="px-1.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                            Oferta
                          </span>
                        )}
                        {mostrarInsigniaNuevo && esNuevo(comercio.created_at, ahora) && (
                          <span className="px-1.5 rounded bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-200">
                            Nuevo
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          comercio.estadoAtencion.estado === 'abierto'
                            ? 'bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300'
                            : comercio.estadoAtencion.estado === 'cierra_pronto'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                            : 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                        }`}
                      >
                        {comercio.estadoAtencion.mensaje}
                      </span>
                      {textoEstadoDelivery(comercio.estadoDelivery) && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                            comercio.estadoDelivery.estado === 'activo'
                              ? 'bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300'
                              : comercio.estadoDelivery.estado === 'pausado'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                              : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
                          }`}
                        >
                          <Bike className="w-3 h-3" aria-hidden="true" />{' '}
                          {textoEstadoDelivery(comercio.estadoDelivery)}
                        </span>
                      )}
                      {comercio.distancia !== null && (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 font-mono bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded-md">
                          {formatearDistanciaTexto(comercio.distancia)}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">
                    {comercio.descripcion_corta}
                  </p>

                  <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t dark:border-gray-700">
                    <span className="flex items-center gap-1 truncate">
                      <MapPin className="w-3.5 h-3.5 text-brand-600 shrink-0" /> {comercio.direccion}
                    </span>
                    <Link
                      to={`/comercio/${comercio.slug}`}
                      className="text-brand-600 font-bold hover:underline shrink-0"
                    >
                      Ver Ficha →
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Bloque informativo y accesos directos (SEO local Nogoyá) */}
      <section
        aria-label="Guía rápida de Nogoyá"
        className="bg-white dark:bg-gray-800 rounded-2xl p-5 border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-300 space-y-3"
      >
        <h2 className="text-sm font-extrabold text-gray-900 dark:text-white">
          Guía útil, comercios y qué hacer en Nogoyá, Entre Ríos
        </h2>
        <p className="leading-relaxed">
          En <strong>NOGOYORK</strong> tenés el mapa interactivo de Nogoyá para saber dónde
          encontrar comercios abiertos ahora, delivery, ofertas del día, emprendimientos locales,
          oficios, empleos, hospitales, policía, bomberos y farmacias de turno.
        </p>
        <nav aria-label="Secciones de Nogoyá" className="flex flex-wrap gap-2 pt-1">
          <Link
            to="/promociones"
            className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-brand-50 dark:hover:bg-gray-600 font-bold text-gray-800 dark:text-gray-200 transition"
          >
            Ofertas en Nogoyá
          </Link>
          <Link
            to="/emprendimientos"
            className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-brand-50 dark:hover:bg-gray-600 font-bold text-gray-800 dark:text-gray-200 transition"
          >
            Emprendimientos en Nogoyá
          </Link>
          <Link
            to="/oficios"
            className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-brand-50 dark:hover:bg-gray-600 font-bold text-gray-800 dark:text-gray-200 transition"
          >
            Oficios y servicios
          </Link>
          <Link
            to="/empleos"
            className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-brand-50 dark:hover:bg-gray-600 font-bold text-gray-800 dark:text-gray-200 transition"
          >
            Empleos en Nogoyá
          </Link>
          <Link
            to="/urgencias"
            className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-brand-50 dark:hover:bg-gray-600 font-bold text-gray-800 dark:text-gray-200 transition"
          >
            Urgencias y teléfonos útiles
          </Link>
          <button
            type="button"
            onClick={() => {
              setGuiaUtilSeleccionada(null);
              setModalGuiaUtilOpen(true);
            }}
            className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-bold hover:bg-sky-100 transition"
          >
            Guía Útil Nogoyá
          </button>
        </nav>
      </section>
    </div>
  );
};