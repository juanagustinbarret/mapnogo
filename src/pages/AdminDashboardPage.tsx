// src/pages/admin/AdminDashboardPage.tsx

import React, { useEffect, useState } from 'react';
import { PanelMetricas } from '@/components/PanelMetricas';
import { OpcionesRubros } from '@/components/OpcionesRubros';
import { AdminNav } from '@/components/AdminNav';
import { AdminGuiaUtilModal, type GuiaItem } from '@/components/AdminGuiaUtilModal';
import { CartelQrModal } from '@/components/CartelQrModal';
import { supabase } from '@/lib/supabase';
import { Comercio, Rubro } from '@/types/database.types';
import { formatearCentavos } from '@/lib/formatters';
import { leerRecaudacion, nombreDelMes, type Recaudacion } from '@/lib/recaudacion';
import { useAuth } from '@/context/AuthContext';
import { hoyArgentina } from '@/lib/fechasArgentina';
import { obtenerMetricasComercio } from '@/lib/metrics';
import { mensajeDeError } from '@/lib/fotosComercio';
import {
  Store,
  DollarSign,
  ExternalLink,
  Trash2,
  Search,
  MapPin,
  Building,
  Shield,
  CheckCircle,
  XCircle,
  Edit,
  LogOut,
  Save,
  BarChart2,
  X,
  HeartPulse,
  Calendar,
  FileText,
  Mail,
  KeyRound,
  Wrench,
  Plus,
  Siren,
  Home,
  Award,
  Phone,
  Rocket,
  Info,
  Clock,
  QrCode,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  useMapEvents,
  useMap,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { PanelLinkRecuperacion } from '@/components/PanelLinkRecuperacion';
import { QrResenasDiferido } from '@/components/QrResenasDiferido';
import { slugLimpio } from '@/lib/rutasQr';
import { crearLinkRecuperacion } from '@/services/linksRecuperacion';
import { horaDeVencimiento } from '@/lib/linksRecuperacion';

type ComercioConEmprendimiento = Comercio & {
  es_emprendimiento?: boolean | null;
};

interface OficioAdmin {
  id: string;
  nombre: string;
  slug: string;
  oficio_rubro: string;
  matricula: string | null;
  descripcion_corta: string;
  descripcion_completa: string | null;
  zona_cobertura: string | null;
  horario_texto: string | null;
  urgencias_24hs: boolean;
  a_domicilio: boolean;
  telefono: string | null;
  whatsapp: string;
  instagram: string | null;
  facebook: string | null;
  foto_url: string | null;
  galeria_urls: string[] | null;
  servicios: string[] | null;
  medios_pago: string[] | null;
  aprobado: boolean;
  habilitado_admin: boolean;
  created_at: string;
  updated_at: string;
  propietario_id: string | null;
  email_contacto: string | null;
  latitud: number | null;
  longitud: number | null;
}

const NOGOYA_LAT = -32.3939;
const NOGOYA_LNG = -59.7881;

const toSlugGuia = (texto: string) =>
  texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'guia-util';

interface SelectorMapaProps {
  latitud: number;
  longitud: number;
  onSeleccionar: (latitud: number, longitud: number) => void;
  colorPin?: string;
}

const SelectorMapa: React.FC<SelectorMapaProps> = ({
  latitud,
  longitud,
  onSeleccionar,
  colorPin = '#2563eb',
}) => {
  const EventosMapa: React.FC = () => {
    useMapEvents({
      click(e) {
        onSeleccionar(e.latlng.lat, e.latlng.lng);
      },
    });

    return null;
  };

  const ActualizarCentro: React.FC = () => {
    const mapa = useMap();

    useEffect(() => {
      mapa.setView([latitud, longitud], mapa.getZoom());
    }, [mapa, latitud, longitud]);

    return null;
  };

  return (
    <MapContainer
      center={[latitud, longitud]}
      zoom={16}
      scrollWheelZoom
      style={{ height: '300px', width: '100%', zIndex: 0 }}
    >
      <TileLayer
        attribution="&copy; OpenStreetMap contributors"
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <EventosMapa />
      <ActualizarCentro />
      <CircleMarker
        center={[latitud, longitud]}
        radius={9}
        pathOptions={{
          color: '#ffffff',
          weight: 3,
          fillColor: colorPin,
          fillOpacity: 1,
        }}
      />
    </MapContainer>
  );
};

const campoClase =
  'w-full px-3.5 py-2.5 border border-gray-300 dark:border-gray-700 rounded-xl text-sm bg-white dark:bg-gray-900 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500';

const etiquetaClase =
  'block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1';

const Seccion: React.FC<{
  titulo: string;
  children: React.ReactNode;
}> = ({ titulo, children }) => (
  <section className="space-y-4">
    <h4 className="font-bold text-sm text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">
      {titulo}
    </h4>
    {children}
  </section>
);

export const AdminDashboardPage: React.FC = () => {
  const { signOut } = useAuth();
  const navigate = useNavigate();

  const [seccionAdmin, setSeccionAdmin] = useState<
    'comercios' | 'emprendimientos' | 'oficios' | 'guia_util'
  >('comercios');

  // ESTADOS COMERCIOS
  const [comercios, setComercios] = useState<ComercioConEmprendimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stats, setStats] = useState({
    totalComercios: 0,
  });

  const [recaudacion, setRecaudacion] = useState<Recaudacion | null | undefined>(undefined);
  const [selectedMetricaOption, setSelectedMetricaOption] = useState<string>('global');

  const [fechaTurno, setFechaTurno] = useState(hoyArgentina());
  const [farmaciaSeleccionadaId, setFarmaciaSeleccionadaId] = useState('');
  const [guardandoTurno, setGuardandoTurno] = useState(false);
  const [eliminandoTurno, setEliminandoTurno] = useState(false);
  const [farmaciaTurnoActual, setFarmaciaTurnoActual] = useState<any | null>(null);

  const [modalEditar, setModalEditar] = useState<ComercioConEmprendimiento | null>(null);
  const [qrDe, setQrDe] = useState<ComercioConEmprendimiento | null>(null);
  const [rubrosEdicion, setRubrosEdicion] = useState<Rubro[]>([]);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [errorEdicion, setErrorEdicion] = useState('');

  const [nuevaPasswordDirecta, setNuevaPasswordDirecta] = useState('');
  const [guardandoClave, setGuardandoClave] = useState(false);
  const [enviandoToken, setEnviandoToken] = useState(false);
  const [linkRecuperacion, setLinkRecuperacion] = useState<{ link: string; vence: string } | null>(null);
  const [errorLink, setErrorLink] = useState('');
  const [verClave, setVerClave] = useState(false);

  // ESTADOS OFICIOS (GESTIÓN DIRECTA SIN USUARIO NI CONTRASEÑA)
  const [oficios, setOficios] = useState<OficioAdmin[]>([]);
  const [loadingOficios, setLoadingOficios] = useState(true);
  const [busquedaOficios, setBusquedaOficios] = useState('');
  const [modalOficioAbierto, setModalOficioAbierto] = useState(false);
  const [editandoOficioId, setEditandoOficioId] = useState<string | null>(null);
  const [guardandoOficio, setGuardandoOficio] = useState(false);
  const [errorOficio, setErrorOficio] = useState('');

  const [ofiNombre, setOfiNombre] = useState('');
  const [ofiSlug, setOfiSlug] = useState('');
  const [ofiRubro, setOfiRubro] = useState('');
  const [ofiMatricula, setOfiMatricula] = useState('');
  const [ofiDescripcionCorta, setOfiDescripcionCorta] = useState('');
  const [ofiDescripcionCompleta, setOfiDescripcionCompleta] = useState('');
  const [ofiWhatsapp, setOfiWhatsapp] = useState('');
  const [ofiTelefono, setOfiTelefono] = useState('');
  const [ofiEmailContacto, setOfiEmailContacto] = useState('');
  const [ofiInstagram, setOfiInstagram] = useState('');
  const [ofiFacebook, setOfiFacebook] = useState('');
  const [ofiZonaCobertura, setOfiZonaCobertura] = useState('Nogoyá y zona');
  const [ofiHorarioTexto, setOfiHorarioTexto] = useState('Lunes a Sábado');
  const [ofiFotoUrl, setOfiFotoUrl] = useState('');
  const [ofiGaleriaTexto, setOfiGaleriaTexto] = useState('');
  const [ofiServiciosTexto, setOfiServiciosTexto] = useState('');
  const [ofiMediosPagoTexto, setOfiMediosPagoTexto] = useState('Efectivo\nTransferencia');
  const [ofiADomicilio, setOfiADomicilio] = useState(true);
  const [ofiUrgencias24hs, setOfiUrgencias24hs] = useState(false);
  const [ofiAprobado, setOfiAprobado] = useState(true);
  const [ofiHabilitadoAdmin, setOfiHabilitadoAdmin] = useState(true);
  const [ofiUsarMapa, setOfiUsarMapa] = useState(false);
  const [ofiLatitud, setOfiLatitud] = useState<number>(NOGOYA_LAT);
  const [ofiLongitud, setOfiLongitud] = useState<number>(NOGOYA_LNG);

  // ESTADOS GUÍA ÚTIL (ABM)
  const [guiaItems, setGuiaItems] = useState<GuiaItem[]>([]);
  const [loadingGuia, setLoadingGuia] = useState(true);
  const [busquedaGuia, setBusquedaGuia] = useState('');
  const [filtroCategoriaGuia, setFiltroCategoriaGuia] = useState('todas');
  const [modalGuiaAbierto, setModalGuiaAbierto] = useState(false);
  const [guiaEditando, setGuiaEditando] = useState<GuiaItem | null>(null);
  const [qrGuiaItem, setQrGuiaItem] = useState<GuiaItem | null>(null);

  const fetchComerciosYStats = async () => {
    try {
      const { data, count, error } = await supabase
        .from('comercios')
        .select('*, rubro:rubros(*)', { count: 'exact' })
        .order('created_at', { ascending: false });

      if (error) throw error;

      const lista = (data ?? []) as unknown as ComercioConEmprendimiento[];
      setComercios(lista);

      setStats({
        totalComercios: count ?? lista.length,
      });

      await fetchFarmaciaDeTurno(fechaTurno);
    } catch (err) {
      console.error('Error al cargar el panel de administración:', err);
    }
  };

  const fetchOficios = async () => {
    setLoadingOficios(true);
    try {
      const { data, error } = await supabase
        .from('oficios')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setOficios((data ?? []) as OficioAdmin[]);
    } catch (err) {
      console.error('Error al cargar los oficios:', err);
    } finally {
      setLoadingOficios(false);
    }
  };

  const fetchGuiaUtil = async () => {
    setLoadingGuia(true);
    try {
      const { data, error } = await supabase
        .from('guia_util')
        .select('*')
        .order('urgencia', { ascending: false })
        .order('orden', { ascending: true })
        .order('nombre', { ascending: true });

      if (error) throw error;
      setGuiaItems((data ?? []) as GuiaItem[]);
    } catch (err) {
      console.error('Error al cargar guía útil:', err);
    } finally {
      setLoadingGuia(false);
    }
  };

  const fetchFarmaciaDeTurno = async (fecha: string) => {
    const { data } = await supabase
      .from('farmacias_turno')
      .select('*, comercio:comercios(*)')
      .eq('fecha', fecha)
      .maybeSingle();

    if (data) {
      setFarmaciaTurnoActual(data);
      setFarmaciaSeleccionadaId(data.comercio_id);
    } else {
      setFarmaciaTurnoActual(null);
      setFarmaciaSeleccionadaId('');
    }
  };

  const cargarRecaudacion = async () => {
    const { data, error } = await supabase.rpc('recaudacion_mes_actual');
    if (error) {
      console.error('No se pudo leer la recaudación:', error.message);
      setRecaudacion(null);
    } else {
      setRecaudacion(leerRecaudacion(data));
    }
  };

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') void cargarRecaudacion();
    };
    window.addEventListener('focus', alVolver);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.removeEventListener('focus', alVolver);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);

  useEffect(() => {
    let montado = true;

    const inicializar = async () => {
      setLoading(true);
      await Promise.all([
        fetchComerciosYStats(),
        fetchOficios(),
        fetchGuiaUtil(),
        cargarRecaudacion(),
      ]);
      if (montado) setLoading(false);
    };

    void inicializar();

    const channel = supabase
      .channel('realtime_admin_central')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comercios' },
        () => {
          void fetchComerciosYStats();
          void cargarRecaudacion();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'oficios' },
        () => {
          void fetchOficios();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guia_util' },
        () => {
          void fetchGuiaUtil();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pagos' },
        () => {
          void cargarRecaudacion();
        }
      )
      .subscribe();

    return () => {
      montado = false;
      void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    fetchFarmaciaDeTurno(fechaTurno);
  }, [fechaTurno]);

  useEffect(() => {
    let cancelado = false;

    const cargarRubros = async () => {
      const { data, error } = await supabase
        .from('rubros')
        .select('*')
        .order('orden', { ascending: true });

      if (cancelado) return;

      if (error) {
        setErrorEdicion(`No se pudieron cargar los rubros: ${error.message}`);
        return;
      }

      setRubrosEdicion((data ?? []) as Rubro[]);
    };

    if (modalEditar) {
      setErrorEdicion('');
      void cargarRubros();
    }

    return () => {
      cancelado = true;
    };
  }, [modalEditar?.id]);

  // HANDLERS GUÍA ÚTIL
  const abrirNuevaGuiaUtil = () => {
    setGuiaEditando(null);
    setModalGuiaAbierto(true);
  };

  const abrirEditarGuiaUtil = (item: GuiaItem) => {
    setGuiaEditando(item);
    setModalGuiaAbierto(true);
  };

  const handleToggleGuiaVisibilidad = async (item: GuiaItem) => {
    const esVisibleActual = item.visible !== false;
    const { error } = await supabase
      .from('guia_util')
      .update({ visible: !esVisibleActual })
      .eq('id', item.id);

    if (error) {
      alert(`No se pudo cambiar la visibilidad: ${error.message}`);
      return;
    }

    await fetchGuiaUtil();
  };

  const handleToggleGuia24hs = async (item: GuiaItem) => {
    const { error } = await supabase
      .from('guia_util')
      .update({ es_24hs: !item.es_24hs })
      .eq('id', item.id);

    if (error) {
      alert(`No se pudo actualizar el estado 24hs: ${error.message}`);
      return;
    }

    await fetchGuiaUtil();
  };

  const handleEliminarGuiaUtil = async (id: string, nombre: string) => {
    if (!confirm(`¿Estás seguro de eliminar "${nombre}" de la Guía Útil?`)) return;

    const { error } = await supabase.from('guia_util').delete().eq('id', id);

    if (error) {
      alert(`Error al eliminar el ítem: ${error.message}`);
      return;
    }

    alert(`"${nombre}" eliminado con éxito.`);
    await fetchGuiaUtil();
  };

  // HANDLERS COMERCIOS
  const handleExportarPDFComercio = async (comercio: ComercioConEmprendimiento) => {
    try {
      const metricas = await obtenerMetricasComercio(comercio.id);

      const { data: suscripcion } = await supabase
        .from('suscripciones')
        .select('*')
        .eq('comercio_id', comercio.id)
        .maybeSingle();

      const { data: promociones } = await supabase
        .from('promociones')
        .select('*')
        .eq('comercio_id', comercio.id);

      const { generarReportePDF } = await import('@/lib/generatePdfReport');
      generarReportePDF(comercio, metricas, suscripcion, promociones || []);
    } catch (err: any) {
      alert('Error al generar el reporte PDF: ' + err.message);
    }
  };

  const handleCambiarPasswordDirecta = async () => {
    if (!modalEditar?.email_comercial) {
      alert('El comercio no tiene un email comercial asignado.');
      return;
    }

    if (!nuevaPasswordDirecta || nuevaPasswordDirecta.length < 8) {
      alert('Ingresá una contraseña de al menos 8 caracteres.');
      return;
    }

    if (nuevaPasswordDirecta !== nuevaPasswordDirecta.trim()) {
      alert('La contraseña no puede empezar ni terminar con espacios.');
      return;
    }

    if (!confirm(`¿Querés cambiar la contraseña para ${modalEditar.email_comercial}?`)) return;

    setGuardandoClave(true);

    try {
      const { error } = await supabase.functions.invoke('admin-cambiar-clave', {
        body: { email: modalEditar.email_comercial.trim(), nuevaPassword: nuevaPasswordDirecta },
      });

      if (error) throw new Error(await mensajeDeError(error, 'No se pudo cambiar la contraseña.'));

      alert(`✅ Contraseña de ${modalEditar.email_comercial} actualizada correctamente.`);
      setNuevaPasswordDirecta('');
    } catch (err: any) {
      alert('Error al cambiar la contraseña: ' + (err.message || 'Ocurrió un error inesperado'));
    } finally {
      setGuardandoClave(false);
    }
  };

  const handleGenerarLinkRecuperacion = async () => {
    if (!modalEditar?.id) return;
    setEnviandoToken(true);
    setErrorLink('');
    try {
      const link = await crearLinkRecuperacion(modalEditar.id);
      setLinkRecuperacion({ link, vence: horaDeVencimiento() });
    } catch (err: any) {
      setErrorLink(err?.message || 'No se pudo generar el link.');
    } finally {
      setEnviandoToken(false);
    }
  };

  const handleGuardarFarmaciaTurno = async () => {
    if (!farmaciaSeleccionadaId) {
      alert('Seleccioná una farmacia.');
      return;
    }

    setGuardandoTurno(true);

    const { error } = await supabase
      .from('farmacias_turno')
      .upsert(
        { fecha: fechaTurno, comercio_id: farmaciaSeleccionadaId },
        { onConflict: 'fecha' }
      );

    setGuardandoTurno(false);

    if (error) {
      alert('Error al asignar la farmacia de turno: ' + error.message);
    } else {
      alert('✅ Farmacia de turno asignada correctamente para el ' + fechaTurno);
      fetchFarmaciaDeTurno(fechaTurno);
    }
  };

  const handleQuitarFarmaciaTurno = async () => {
    if (!farmaciaTurnoActual) return;
    if (!confirm(`¿Querés quitar la farmacia de turno asignada para el ${fechaTurno}?`)) return;

    setEliminandoTurno(true);

    const { error } = await supabase
      .from('farmacias_turno')
      .delete()
      .eq('fecha', fechaTurno);

    setEliminandoTurno(false);

    if (error) {
      alert('Error al quitar la farmacia de turno: ' + error.message);
    } else {
      alert('✅ Se quitó la farmacia de turno para la fecha ' + fechaTurno);
      setFarmaciaTurnoActual(null);
      setFarmaciaSeleccionadaId('');
    }
  };

  const handleToggleEstadoPago = async (
    id: string,
    estadoActual: boolean
  ) => {
    const { error } = await supabase
      .from('comercios')
      .update({ habilitado_admin: !estadoActual })
      .eq('id', id);

    if (error) {
      alert(`No se pudo cambiar el estado: ${error.message}`);
      return;
    }

    await fetchComerciosYStats();
  };

  const handleEliminarComercio = async (id: string, nombre: string) => {
    if (!confirm(`¿Estás seguro de eliminar "${nombre}"?`)) return;

    const { error } = await supabase
      .from('comercios')
      .delete()
      .eq('id', id);

    if (error) {
      alert(`Error al eliminar el comercio: ${error.message}`);
      return;
    }

    if (selectedMetricaOption === id) {
      setSelectedMetricaOption('global');
    }

    alert(`Comercio "${nombre}" eliminado con éxito.`);
    await fetchComerciosYStats();
  };

  const abrirEdicion = (comercio: ComercioConEmprendimiento) => {
    setErrorEdicion('');
    setNuevaPasswordDirecta('');
    setLinkRecuperacion(null);
    setErrorLink('');
    setVerClave(false);
    setModalEditar({
      ...comercio,
      descripcion_corta: comercio.descripcion_corta ?? '',
      descripcion_completa: comercio.descripcion_completa ?? '',
      direccion: comercio.direccion ?? '',
      telefono: comercio.telefono ?? '',
      whatsapp: comercio.whatsapp ?? '',
      email_comercial: comercio.email_comercial ?? '',
      sitio_web: comercio.sitio_web ?? '',
      instagram: comercio.instagram ?? '',
      facebook: comercio.facebook ?? '',
      logo_url: comercio.logo_url ?? '',
      galeria_urls: [...(comercio.galeria_urls ?? [])],
      servicios: [...(comercio.servicios ?? [])],
      medios_pago: [...(comercio.medios_pago ?? [])],
      es_emprendimiento: Boolean(comercio.es_emprendimiento),
    });
  };

  const handleGuardarEdicion = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (!modalEditar || guardandoEdicion) return;

    const latitud = Number(modalEditar.latitud);
    const longitud = Number(modalEditar.longitud);

    if (
      !Number.isFinite(latitud) ||
      !Number.isFinite(longitud) ||
      latitud < -90 ||
      latitud > 90 ||
      longitud < -180 ||
      longitud > 180
    ) {
      setErrorEdicion('Ingresá una latitud y longitud válidas.');
      return;
    }

    if (!modalEditar.nombre.trim()) {
      setErrorEdicion('El nombre del comercio es obligatorio.');
      return;
    }

    if (!modalEditar.rubro_id) {
      setErrorEdicion('Seleccioná un rubro.');
      return;
    }

    if (!slugLimpio(modalEditar.slug)) {
      setErrorEdicion('El slug del comercio es obligatorio (letras o números).');
      return;
    }

    setGuardandoEdicion(true);
    setErrorEdicion('');

    const listaLimpia = (valores?: string[]) =>
      (valores ?? []).map((v) => v.trim()).filter(Boolean);

    try {
      const { error } = await supabase
        .from('comercios')
        .update({
          nombre: modalEditar.nombre.trim(),
          slug: slugLimpio(modalEditar.slug),
          descripcion_corta: modalEditar.descripcion_corta?.trim() ?? '',
          descripcion_completa:
            modalEditar.descripcion_completa?.trim() || null,
          rubro_id: modalEditar.rubro_id,
          direccion: modalEditar.direccion.trim(),
          latitud,
          longitud,
          telefono: modalEditar.telefono?.trim() || null,
          whatsapp: modalEditar.whatsapp?.trim() ?? '',
          email_comercial: modalEditar.email_comercial?.trim().toLowerCase() || null,
          sitio_web: modalEditar.sitio_web?.trim() || null,
          instagram: modalEditar.instagram?.trim() || null,
          facebook: modalEditar.facebook?.trim() || null,
          logo_url: modalEditar.logo_url?.trim() || null,
          galeria_urls: listaLimpia(modalEditar.galeria_urls),
          servicios: listaLimpia(modalEditar.servicios),
          medios_pago: listaLimpia(modalEditar.medios_pago),
          aprobado: modalEditar.aprobado,
          habilitado_admin: modalEditar.habilitado_admin,
          es_emprendimiento: Boolean(modalEditar.es_emprendimiento),
        })
        .eq('id', modalEditar.id);

      if (error?.code === '23505') throw new Error(`El slug "${slugLimpio(modalEditar.slug)}" ya lo usa otro comercio. Probá con otro.`);
      if (error) throw error;

      setModalEditar(null);
      await fetchComerciosYStats();
      alert('Los cambios se guardaron correctamente.');
    } catch (err) {
      setErrorEdicion(
        `No se pudieron guardar los cambios: ${
          err instanceof Error ? err.message : 'Error desconocido'
        }`
      );
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const actualizarCampo = <K extends keyof ComercioConEmprendimiento>(
    campo: K,
    valor: ComercioConEmprendimiento[K]
  ) => {
    setModalEditar((actual) =>
      actual ? { ...actual, [campo]: valor } : actual
    );
  };

  // HANDLERS OFICIOS (CREAR Y EDITAR SIN USUARIO/CONTRASEÑA)
  const abrirNuevoOficio = () => {
    setErrorOficio('');
    setEditandoOficioId(null);
    setOfiNombre('');
    setOfiSlug('');
    setOfiRubro('');
    setOfiMatricula('');
    setOfiDescripcionCorta('');
    setOfiDescripcionCompleta('');
    setOfiWhatsapp('');
    setOfiTelefono('');
    setOfiEmailContacto('');
    setOfiInstagram('');
    setOfiFacebook('');
    setOfiZonaCobertura('Nogoyá y zona');
    setOfiHorarioTexto('Lunes a Sábado');
    setOfiFotoUrl('');
    setOfiGaleriaTexto('');
    setOfiServiciosTexto('');
    setOfiMediosPagoTexto('Efectivo\nTransferencia');
    setOfiADomicilio(true);
    setOfiUrgencias24hs(false);
    setOfiAprobado(true);
    setOfiHabilitadoAdmin(true);
    setOfiUsarMapa(false);
    setOfiLatitud(NOGOYA_LAT);
    setOfiLongitud(NOGOYA_LNG);
    setModalOficioAbierto(true);
  };

  const abrirEditarOficio = (ofi: OficioAdmin) => {
    setErrorOficio('');
    setEditandoOficioId(ofi.id);
    setOfiNombre(ofi.nombre || '');
    setOfiSlug(ofi.slug || '');
    setOfiRubro(ofi.oficio_rubro || '');
    setOfiMatricula(ofi.matricula || '');
    setOfiDescripcionCorta(ofi.descripcion_corta || '');
    setOfiDescripcionCompleta(ofi.descripcion_completa || '');
    setOfiWhatsapp(ofi.whatsapp || '');
    setOfiTelefono(ofi.telefono || '');
    setOfiEmailContacto(ofi.email_contacto || '');
    setOfiInstagram(ofi.instagram || '');
    setOfiFacebook(ofi.facebook || '');
    setOfiZonaCobertura(ofi.zona_cobertura || 'Nogoyá y zona');
    setOfiHorarioTexto(ofi.horario_texto || 'Lunes a Sábado');
    setOfiFotoUrl(ofi.foto_url || '');
    setOfiGaleriaTexto((ofi.galeria_urls ?? []).join('\n'));
    setOfiServiciosTexto((ofi.servicios ?? []).join('\n'));
    setOfiMediosPagoTexto((ofi.medios_pago ?? ['Efectivo', 'Transferencia']).join('\n'));
    setOfiADomicilio(Boolean(ofi.a_domicilio));
    setOfiUrgencias24hs(Boolean(ofi.urgencias_24hs));
    setOfiAprobado(Boolean(ofi.aprobado));
    setOfiHabilitadoAdmin(Boolean(ofi.habilitado_admin));

    const tieneCoords =
      typeof ofi.latitud === 'number' &&
      typeof ofi.longitud === 'number' &&
      Number.isFinite(ofi.latitud) &&
      Number.isFinite(ofi.longitud);

    setOfiUsarMapa(tieneCoords);
    setOfiLatitud(tieneCoords ? (ofi.latitud as number) : NOGOYA_LAT);
    setOfiLongitud(tieneCoords ? (ofi.longitud as number) : NOGOYA_LNG);
    setModalOficioAbierto(true);
  };

  const handleGuardarOficio = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (guardandoOficio) return;

    if (!ofiNombre.trim() || !ofiRubro.trim() || !ofiWhatsapp.trim()) {
      setErrorOficio('Nombre, Rubro/Oficio y WhatsApp son obligatorios.');
      return;
    }

    if (ofiUsarMapa) {
      const lat = Number(ofiLatitud);
      const lng = Number(ofiLongitud);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        setErrorOficio('Ingresá coordenadas de latitud y longitud válidas.');
        return;
      }
    }

    setGuardandoOficio(true);
    setErrorOficio('');

    const limpiarLineas = (texto: string) =>
      texto
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

    const slugFinal = editandoOficioId
      ? slugLimpio(ofiSlug) || `${slugLimpio(ofiNombre)}-${Date.now().toString().slice(-4)}`
      : `${slugLimpio(ofiNombre) || 'oficio'}-${Date.now().toString().slice(-4)}`;

    const payload = {
      nombre: ofiNombre.trim(),
      slug: slugFinal,
      oficio_rubro: ofiRubro.trim(),
      matricula: ofiMatricula.trim() || null,
      descripcion_corta:
        ofiDescripcionCorta.trim() ||
        `Servicio de ${ofiRubro.trim()} en ${ofiZonaCobertura.trim() || 'Nogoyá'}.`,
      descripcion_completa: ofiDescripcionCompleta.trim() || null,
      zona_cobertura: ofiZonaCobertura.trim() || 'Nogoyá y zona',
      horario_texto: ofiHorarioTexto.trim() || 'Lunes a Sábado',
      urgencias_24hs: ofiUrgencias24hs,
      a_domicilio: ofiADomicilio,
      telefono: ofiTelefono.trim() || null,
      whatsapp: ofiWhatsapp.trim(),
      email_contacto: ofiEmailContacto.trim().toLowerCase() || null,
      instagram: ofiInstagram.trim() || null,
      facebook: ofiFacebook.trim() || null,
      foto_url: ofiFotoUrl.trim() || null,
      galeria_urls: limpiarLineas(ofiGaleriaTexto),
      servicios: limpiarLineas(ofiServiciosTexto),
      medios_pago: limpiarLineas(ofiMediosPagoTexto),
      aprobado: ofiAprobado,
      habilitado_admin: ofiHabilitadoAdmin,
      latitud: ofiUsarMapa ? Number(ofiLatitud) : null,
      longitud: ofiUsarMapa ? Number(ofiLongitud) : null,
      updated_at: new Date().toISOString(),
    };

    try {
      const { error } = editandoOficioId
        ? await supabase.from('oficios').update(payload).eq('id', editandoOficioId)
        : await supabase.from('oficios').insert(payload);

      if (error?.code === '23505') {
        throw new Error(`El slug "${slugFinal}" ya existe. Probá con otro.`);
      }
      if (error) throw error;

      setModalOficioAbierto(false);
      await fetchOficios();
      alert(editandoOficioId ? 'Oficio actualizado correctamente.' : 'Oficio creado y publicado.');
    } catch (err) {
      setErrorOficio(
        `No se pudo guardar el oficio: ${
          err instanceof Error ? err.message : 'Error desconocido'
        }`
      );
    } finally {
      setGuardandoOficio(false);
    }
  };

  const handleToggleOficioVisibilidad = async (ofi: OficioAdmin) => {
    const nuevoEstado = !(ofi.aprobado && ofi.habilitado_admin);
    const { error } = await supabase
      .from('oficios')
      .update({ aprobado: nuevoEstado, habilitado_admin: nuevoEstado })
      .eq('id', ofi.id);

    if (error) {
      alert(`No se pudo cambiar la visibilidad: ${error.message}`);
      return;
    }

    await fetchOficios();
  };

  const handleToggleOficio24hs = async (ofi: OficioAdmin) => {
    const { error } = await supabase
      .from('oficios')
      .update({ urgencias_24hs: !ofi.urgencias_24hs })
      .eq('id', ofi.id);

    if (error) {
      alert(`No se pudo cambiar el estado 24hs: ${error.message}`);
      return;
    }

    await fetchOficios();
  };

  const handleEliminarOficio = async (id: string, nombre: string) => {
    if (!confirm(`¿Estás seguro de eliminar el oficio "${nombre}"?`)) return;

    const { error } = await supabase.from('oficios').delete().eq('id', id);

    if (error) {
      alert(`Error al eliminar el oficio: ${error.message}`);
      return;
    }

    alert(`Oficio "${nombre}" eliminado con éxito.`);
    await fetchOficios();
  };

  const emprendimientosLista = comercios.filter((c) => Boolean(c.es_emprendimiento));

  const listaBaseActiva =
    seccionAdmin === 'emprendimientos' ? emprendimientosLista : comercios;

  const comerciosFiltrados = listaBaseActiva.filter(
    (c) =>
      c.nombre.toLowerCase().includes(search.toLowerCase()) ||
      c.direccion?.toLowerCase().includes(search.toLowerCase()) ||
      c.whatsapp?.includes(search) ||
      c.email_comercial?.toLowerCase().includes(search.toLowerCase())
  );

  const oficiosFiltrados = oficios.filter(
    (o) =>
      o.nombre.toLowerCase().includes(busquedaOficios.toLowerCase()) ||
      o.oficio_rubro.toLowerCase().includes(busquedaOficios.toLowerCase()) ||
      o.whatsapp?.includes(busquedaOficios) ||
      o.zona_cobertura?.toLowerCase().includes(busquedaOficios.toLowerCase())
  );

  const categoriasGuiaDisponibles = Array.from(
    new Set(guiaItems.map((i) => i.categoria).filter(Boolean))
  );

  const guiaFiltrada = guiaItems.filter((item) => {
    if (filtroCategoriaGuia !== 'todas' && item.categoria !== filtroCategoriaGuia) {
      return false;
    }
    const q = busquedaGuia.toLowerCase();
    if (!q) return true;
    return (
      item.nombre.toLowerCase().includes(q) ||
      item.categoria.toLowerCase().includes(q) ||
      item.direccion.toLowerCase().includes(q) ||
      (item.telefono || '').toLowerCase().includes(q) ||
      (item.whatsapp || '').toLowerCase().includes(q)
    );
  });

  const totalGuia24hs = guiaItems.filter((i) => Boolean(i.es_24hs || i.urgencia)).length;

  const farmaciasDisponibles = comercios.filter(
    (c) =>
      c.nombre.toLowerCase().includes('farmacia') ||
      c.rubro?.nombre?.toLowerCase().includes('farmacia')
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8 animate-in fade-in duration-300">
      {/* ENCABEZADO Y BARRA DE NAVEGACIÓN */}
      <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-200 dark:border-gray-700 shadow-sm p-4 sm:p-6 space-y-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
              <Shield className="w-6 h-6 text-brand-600" />
              Panel Administrador Central
            </h1>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Gestión de comercios, emprendimientos, oficios, guía útil, métricas y cobranzas.
            </p>
          </div>

          <button
            onClick={() => {
              void signOut();
              navigate('/admin/login');
            }}
            className="w-full lg:w-auto px-4 py-2 bg-red-50 text-red-600 hover:bg-red-100 dark:bg-red-950/40 dark:text-red-300 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Cerrar sesión
          </button>
        </div>

        <AdminNav />
      </div>

      {/* INDICADORES */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border dark:border-gray-700 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase">Total comercios</p>
            <p className="text-3xl font-bold mt-1">{stats.totalComercios}</p>
            {emprendimientosLista.length > 0 && (
              <p className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 mt-0.5">
                Incluye {emprendimientosLista.length} emprendimiento{emprendimientosLista.length === 1 ? '' : 's'}
              </p>
            )}
          </div>
          <Store className="w-7 h-7 text-brand-600" />
        </div>

        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border dark:border-gray-700 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Recaudación activa</p>

            {recaudacion === undefined ? (
              <div className="h-8 w-32 mt-1 rounded-lg bg-gray-200 dark:bg-gray-700 animate-pulse" role="status" aria-label="Cargando recaudación" />
            ) : recaudacion === null ? (
              <p className="text-sm font-semibold text-gray-500 mt-1">Sin datos</p>
            ) : (
              <>
                <p className="text-2xl font-bold text-green-600 mt-1">{formatearCentavos(recaudacion.centavos)}</p>
                <p className="text-xs text-gray-500 mt-0.5">Pagos registrados en {nombreDelMes(recaudacion.desde)}</p>
              </>
            )}
          </div>
          <DollarSign className="w-7 h-7 text-green-600 shrink-0" />
        </div>

        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border dark:border-gray-700 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase">Oficios cargados</p>
            <p className="text-3xl font-bold text-amber-600 mt-1">{oficios.length}</p>
          </div>
          <Wrench className="w-7 h-7 text-amber-600" />
        </div>

        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border dark:border-gray-700 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase">Guía Útil</p>
            <p className="text-3xl font-bold text-sky-600 mt-1">{guiaItems.length}</p>
            {totalGuia24hs > 0 && (
              <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                {totalGuia24hs} de urgencia / 24hs
              </p>
            )}
          </div>
          <Info className="w-7 h-7 text-sky-600" />
        </div>
      </div>

      {/* GESTIÓN DE FARMACIAS DE TURNO */}
      <div className="bg-white dark:bg-gray-800 p-5 sm:p-6 rounded-2xl border dark:border-gray-700 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b dark:border-gray-700 pb-3">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <HeartPulse className="w-5 h-5 text-rose-500" />
              Gestión de Farmacia de Turno
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Asigná o remové qué farmacia estará de turno en Nogoyá para cada fecha.
            </p>
          </div>

          {farmaciaTurnoActual?.comercio && (
            <span className="px-3 py-1 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl text-xs font-bold flex items-center gap-1.5">
              🏥 Asignada: {farmaciaTurnoActual.comercio.nombre}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className={etiquetaClase}>
              <Calendar className="w-3.5 h-3.5 inline mr-1 text-gray-400" /> Fecha del Turno
            </label>
            <input
              type="date"
              value={fechaTurno}
              onChange={(e) => setFechaTurno(e.target.value)}
              className={campoClase}
            />
          </div>

          <div>
            <label className={etiquetaClase}>Farmacia Asignada</label>
            <select
              value={farmaciaSeleccionadaId}
              onChange={(e) => setFarmaciaSeleccionadaId(e.target.value)}
              className={campoClase}
            >
              <option value="">Seleccionar farmacia...</option>
              {farmaciasDisponibles.length === 0 ? (
                comercios.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))
              ) : (
                farmaciasDisponibles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={guardandoTurno || eliminandoTurno}
              onClick={handleGuardarFarmaciaTurno}
              className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition shadow-sm"
            >
              <Save className="w-4 h-4" />
              {guardandoTurno ? 'Guardando...' : 'Asignar Turno'}
            </button>

            {farmaciaTurnoActual && (
              <button
                type="button"
                disabled={guardandoTurno || eliminandoTurno}
                onClick={handleQuitarFarmaciaTurno}
                className="px-3.5 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-300 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shrink-0"
                title="Quitar turno activo"
              >
                <Trash2 className="w-4 h-4" />
                {eliminandoTurno ? 'Quitando...' : 'Quitar'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MÉTRICAS */}
      <div className="bg-white dark:bg-gray-800 p-4 sm:p-6 rounded-2xl border dark:border-gray-700 space-y-5">
        <div className="flex flex-col sm:flex-row justify-between gap-3 sm:items-center">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <BarChart2 className="w-5 h-5 text-brand-600" />
              Métricas e Interacciones
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Visualizá el impacto global o filtrá por comercio individual.
            </p>
          </div>

          <select
            value={selectedMetricaOption}
            onChange={(e) => setSelectedMetricaOption(e.target.value)}
            className={`${campoClase} sm:max-w-sm font-semibold`}
          >
            <option value="global">📊 TODAS LAS MÉTRICAS COMBINADAS (GLOBAL)</option>
            {comercios.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre} ({c.direccion || 'Sin dirección'})
              </option>
            ))}
          </select>
        </div>

        <PanelMetricas comercioId={selectedMetricaOption === 'global' ? undefined : selectedMetricaOption} />
      </div>

      {/* PESTAÑAS: COMERCIOS vs EMPRENDIMIENTOS vs OFICIOS vs GUÍA ÚTIL */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSeccionAdmin('comercios')}
          className={`px-5 py-3 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
            seccionAdmin === 'comercios'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-50'
          }`}
        >
          <Building className="w-4 h-4" /> Todos ({comercios.length})
        </button>

        <button
          type="button"
          onClick={() => setSeccionAdmin('emprendimientos')}
          className={`px-5 py-3 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
            seccionAdmin === 'emprendimientos'
              ? 'bg-purple-600 text-white shadow-sm'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-50'
          }`}
        >
          <Rocket className="w-4 h-4" /> Emprendimientos ({emprendimientosLista.length})
        </button>

        <button
          type="button"
          onClick={() => setSeccionAdmin('oficios')}
          className={`px-5 py-3 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
            seccionAdmin === 'oficios'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-50'
          }`}
        >
          <Wrench className="w-4 h-4" /> Oficios y Servicios ({oficios.length})
        </button>

        <button
          type="button"
          onClick={() => setSeccionAdmin('guia_util')}
          className={`px-5 py-3 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 transition cursor-pointer ${
            seccionAdmin === 'guia_util'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 hover:bg-gray-50'
          }`}
        >
          <Info className="w-4 h-4" /> Guía Útil ({guiaItems.length})
        </button>
      </div>

      {/* VISTA PESTAÑA: GUÍA ÚTIL */}
      {seccionAdmin === 'guia_util' ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border dark:border-gray-700 p-4 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row justify-between gap-4 lg:items-center">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Info className="w-5 h-5 text-sky-600" />
                Guía Útil y Urgencias de Nogoyá ({guiaItems.length})
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Administrá teléfonos útiles, policía, bomberos, hospitales, remises, estaciones y lugares 24hs.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                <input
                  value={busquedaGuia}
                  onChange={(e) => setBusquedaGuia(e.target.value)}
                  placeholder="Buscar nombre, teléfono o dirección..."
                  className={`${campoClase} pl-9`}
                />
              </div>

              <select
                aria-label="Filtrar Guía Útil por categoría"
                value={filtroCategoriaGuia}
                onChange={(e) => setFiltroCategoriaGuia(e.target.value)}
                className={`${campoClase} sm:w-52 font-semibold`}
              >
                <option value="todas">Todas las categorías ({guiaItems.length})</option>
                {categoriasGuiaDisponibles.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat} ({guiaItems.filter((i) => i.categoria === cat).length})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={abrirNuevaGuiaUtil}
                className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" /> Nuevo Ítem
              </button>
            </div>
          </div>

          {loadingGuia ? (
            <div className="p-12 text-center text-gray-500">
              Cargando Guía Útil...
            </div>
          ) : guiaFiltrada.length === 0 ? (
            <div className="p-10 text-center text-gray-500">
              No se encontraron elementos en la Guía Útil. Tocá <strong>"Nuevo Ítem"</strong> para agregar uno.
            </div>
          ) : (
            <div className="space-y-3">
              {guiaFiltrada.map((item) => {
                const esVisible = item.visible !== false;
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 text-[11px] font-extrabold uppercase">
                          {item.categoria}
                        </span>
                        {item.urgencia && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-extrabold inline-flex items-center gap-1">
                            <Siren className="w-3 h-3" /> Urgencia
                          </span>
                        )}
                        {item.es_24hs && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-extrabold inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> 24hs
                          </span>
                        )}
                        <span className="text-[11px] text-gray-400 font-semibold">
                          Orden: #{item.orden}
                        </span>
                      </div>

                      <h3 className="font-bold text-gray-900 dark:text-white">
                        {item.nombre}
                      </h3>

                      <p className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-3">
                        {item.telefono && (
                          <span className="inline-flex items-center gap-1 font-semibold text-gray-700 dark:text-gray-300">
                            <Phone className="w-3.5 h-3.5 text-sky-600" /> {item.telefono}
                          </span>
                        )}
                        {item.whatsapp && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                            WhatsApp: {item.whatsapp}
                          </span>
                        )}
                        {item.direccion && <span>· {item.direccion}</span>}
                        {item.latitud != null && item.longitud != null && (
                          <span className="text-sky-600 font-semibold inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" /> Con pin
                          </span>
                        )}
                      </p>

                      <div className="flex flex-wrap gap-2 mt-2">
                        <span className={`px-2 py-1 rounded-lg text-xs font-bold ${esVisible ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                          {esVisible ? 'Visible' : 'Oculto'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleGuiaVisibilidad(item)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                          esVisible ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {esVisible ? (
                          <><CheckCircle className="w-4 h-4" /> Visible</>
                        ) : (
                          <><XCircle className="w-4 h-4" /> Oculto</>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleGuia24hs(item)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                          item.es_24hs
                            ? 'bg-emerald-600 text-white'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        }`}
                      >
                        <Clock className="w-4 h-4" /> 24hs
                      </button>

                      <button
                        type="button"
                        onClick={() => setQrGuiaItem(item)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 inline-flex items-center gap-1 cursor-pointer"
                        aria-label={`Cartel QR de ${item.nombre}`}
                        title="Ver y descargar cartel QR"
                      >
                        <QrCode className="w-4 h-4" /> QR
                      </button>

                      <button
                        type="button"
                        onClick={() => abrirEditarGuiaUtil(item)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit className="w-4 h-4" /> Editar
                      </button>

                      <Link
                        to={`/?guia=${encodeURIComponent(item.id)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-2 rounded-xl text-xs font-bold border dark:border-gray-700 inline-flex items-center gap-1"
                        title="Abrir ficha pública de esta Guía Útil"
                      >
                        <ExternalLink className="w-4 h-4" /> Ver
                      </Link>

                      <button
                        type="button"
                        onClick={() => void handleEliminarGuiaUtil(item.id, item.nombre)}
                        className="px-3 py-2 rounded-xl text-xs font-bold text-red-600 border border-red-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" /> Eliminar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : seccionAdmin === 'oficios' ? (
        /* VISTA PESTAÑA: OFICIOS */
        <div className="bg-white dark:bg-gray-800 rounded-2xl border dark:border-gray-700 p-4 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row justify-between gap-4 md:items-center">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Wrench className="w-5 h-5 text-amber-600" />
                Todos los Oficios y Servicios
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Creá y editá prestadores directamente sin necesidad de crearles usuario ni contraseña.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                <input
                  value={busquedaOficios}
                  onChange={(e) => setBusquedaOficios(e.target.value)}
                  placeholder="Buscar por nombre, rubro o WhatsApp..."
                  className={`${campoClase} pl-9`}
                />
              </div>

              <button
                type="button"
                onClick={abrirNuevoOficio}
                className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" /> Nuevo Oficio
              </button>
            </div>
          </div>

          {loadingOficios ? (
            <div className="p-12 text-center text-gray-500">
              Cargando oficios...
            </div>
          ) : oficiosFiltrados.length === 0 ? (
            <div className="p-10 text-center text-gray-500">
              No se encontraron oficios. Tocá <strong>"Nuevo Oficio"</strong> para cargar el primero.
            </div>
          ) : (
            <div className="space-y-3">
              {oficiosFiltrados.map((ofi) => {
                const visible = Boolean(ofi.aprobado && ofi.habilitado_admin);
                return (
                  <div
                    key={ofi.id}
                    className="p-4 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-extrabold uppercase">
                          {ofi.oficio_rubro}
                        </span>
                        {ofi.urgencias_24hs && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px] font-extrabold inline-flex items-center gap-1">
                            <Siren className="w-3 h-3" /> 24hs
                          </span>
                        )}
                        {ofi.matricula && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold inline-flex items-center gap-1">
                            <Award className="w-3 h-3" /> Mat. {ofi.matricula}
                          </span>
                        )}
                      </div>

                      <h3 className="font-bold text-gray-900 dark:text-white">
                        {ofi.nombre}
                      </h3>

                      <p className="text-xs text-gray-500 mt-1 flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-emerald-600" /> {ofi.whatsapp}
                        </span>
                        <span>· {ofi.zona_cobertura || 'Nogoyá'}</span>
                        {ofi.latitud && ofi.longitud && (
                          <span className="text-amber-600 font-semibold inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" /> Con pin en mapa
                          </span>
                        )}
                      </p>

                      <div className="flex flex-wrap gap-2 mt-2">
                        <span className={`px-2 py-1 rounded-lg text-xs font-bold ${ofi.aprobado ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}`}>
                          {ofi.aprobado ? 'Aprobado' : 'Pendiente'}
                        </span>
                        <span className={`px-2 py-1 rounded-lg text-xs font-bold ${visible ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                          {visible ? 'Visible' : 'Oculto'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleOficioVisibilidad(ofi)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${visible ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
                      >
                        {visible ? (
                          <><CheckCircle className="w-4 h-4" /> Visible</>
                        ) : (
                          <><XCircle className="w-4 h-4" /> Oculto</>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleToggleOficio24hs(ofi)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                          ofi.urgencias_24hs
                            ? 'bg-rose-600 text-white'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                        }`}
                      >
                        <Siren className="w-4 h-4" /> 24hs
                      </button>

                      <button
                        type="button"
                        onClick={() => abrirEditarOficio(ofi)}
                        className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit className="w-4 h-4" /> Editar
                      </button>

                      <Link
                        to={`/oficio/${ofi.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-2 rounded-xl text-xs font-bold border dark:border-gray-700 inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-4 h-4" /> Ver
                      </Link>

                      <button
                        type="button"
                        onClick={() => void handleEliminarOficio(ofi.id, ofi.nombre)}
                        className="px-3 py-2 rounded-xl text-xs font-bold text-red-600 border border-red-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" /> Eliminar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* VISTA PESTAÑA: COMERCIOS O EMPRENDIMIENTOS */
        <div className="bg-white dark:bg-gray-800 rounded-2xl border dark:border-gray-700 p-4 sm:p-6 space-y-5">
          <div className="flex flex-col md:flex-row justify-between gap-4 md:items-center">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                {seccionAdmin === 'emprendimientos' ? (
                  <>
                    <Rocket className="w-5 h-5 text-purple-600" />
                    Emprendimientos registrados
                  </>
                ) : (
                  <>
                    <Building className="w-5 h-5 text-brand-600" />
                    Todos los comercios y emprendimientos
                  </>
                )}
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Editá los datos, cuentas asignadas, descargá métricas en PDF o cambiá la visibilidad del local.
              </p>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, email o WhatsApp..."
                className={`${campoClase} pl-9`}
              />
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-gray-500">
              Cargando...
            </div>
          ) : comerciosFiltrados.length === 0 ? (
            <div className="p-10 text-center text-gray-500">
              {seccionAdmin === 'emprendimientos'
                ? 'Todavía no hay emprendimientos marcados. Podés marcar uno desde "Editar" o desde "Nuevo Comercio".'
                : 'No se encontraron comercios.'}
            </div>
          ) : (
            <div className="space-y-3">
              {comerciosFiltrados.map((comercio) => (
                <div
                  key={comercio.id}
                  className="p-4 rounded-2xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-gray-900 dark:text-white">
                        {comercio.nombre}
                      </h3>
                      {comercio.es_emprendimiento && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 inline-flex items-center gap-1">
                          <Rocket className="w-3 h-3" /> Emprendimiento
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      {comercio.direccion || 'Sin dirección'}
                    </p>
                    <p className="text-xs text-brand-600 font-semibold mt-1 flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5" /> Email asignado: {comercio.email_comercial || 'Sin mail cargado'}
                    </p>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <span className={`px-2 py-1 rounded-lg text-xs font-bold ${comercio.aprobado ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'}`}>
                        {comercio.aprobado ? 'Aprobado' : 'Pendiente de aprobación'}
                      </span>
                      <span className={`px-2 py-1 rounded-lg text-xs font-bold ${comercio.habilitado_admin ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                        {comercio.habilitado_admin ? 'Visible' : 'Oculto'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggleEstadoPago(comercio.id, comercio.habilitado_admin)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1 ${comercio.habilitado_admin ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
                    >
                      {comercio.habilitado_admin ? (
                        <><CheckCircle className="w-4 h-4" /> Visible</>
                      ) : (
                        <><XCircle className="w-4 h-4" /> Oculto</>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleExportarPDFComercio(comercio)}
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 transition shadow-sm"
                      title="Exportar métricas e información a PDF"
                    >
                      <FileText className="w-4 h-4" /> PDF
                    </button>

                    <button
                      type="button"
                      onClick={() => setQrDe(comercio)}
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 inline-flex items-center gap-1"
                      aria-label={`QR de reseñas de ${comercio.nombre}`}
                    >
                      QR
                    </button>

                    <button
                      type="button"
                      onClick={() => abrirEdicion(comercio)}
                      className="px-3 py-2 rounded-xl text-xs font-bold bg-brand-600 text-white inline-flex items-center gap-1"
                    >
                      <Edit className="w-4 h-4" /> Editar
                    </button>

                    <Link
                      to={`/comercio/${comercio.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-2 rounded-xl text-xs font-bold border dark:border-gray-700 inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-4 h-4" /> Ver
                    </Link>

                    <button
                      type="button"
                      onClick={() => void handleEliminarComercio(comercio.id, comercio.nombre)}
                      className="px-3 py-2 rounded-xl text-xs font-bold text-red-600 border border-red-200 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-4 h-4" /> Eliminar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL DE CREACIÓN / EDICIÓN DE GUÍA ÚTIL */}
      {modalGuiaAbierto && (
        <AdminGuiaUtilModal
          isOpen={modalGuiaAbierto}
          onClose={() => {
            setModalGuiaAbierto(false);
            setGuiaEditando(null);
          }}
          initialItem={guiaEditando}
          onSaved={() => {
            void fetchGuiaUtil();
          }}
        />
      )}

      {/* MODAL CARTEL QR DE GUÍA ÚTIL */}
      {qrGuiaItem && (
        <CartelQrModal
          isOpen={Boolean(qrGuiaItem)}
          onClose={() => setQrGuiaItem(null)}
          nombre={qrGuiaItem.nombre}
          slug={toSlugGuia(qrGuiaItem.nombre)}
          subtitulo={`Guía Útil · ${qrGuiaItem.categoria}`}
          urlFicha={`${window.location.origin}/?guia=${encodeURIComponent(qrGuiaItem.id)}`}
          tituloModal="Cartel QR — Guía Útil"
        />
      )}

      {/* MODAL DE CREACIÓN / EDICIÓN DE OFICIO */}
      {modalOficioAbierto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-3xl w-full max-h-[94dvh] overflow-y-auto p-5 sm:p-6 space-y-6 shadow-2xl border border-gray-200 dark:border-gray-700">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-amber-600" />
                  {editandoOficioId ? 'Editar oficio' : 'Nuevo oficio (sin usuario ni contraseña)'}
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  {editandoOficioId ? ofiNombre : 'Carga directa administrada por NOGOYORK'}
                </p>
              </div>
              <button
                type="button"
                disabled={guardandoOficio}
                onClick={() => setModalOficioAbierto(false)}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorOficio && (
              <div role="alert" className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm">
                {errorOficio}
              </div>
            )}

            <form onSubmit={handleGuardarOficio} className="space-y-7">
              <Seccion titulo="Datos generales del prestador">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={etiquetaClase}>Nombre o Marca *</label>
                    <input
                      required
                      value={ofiNombre}
                      onChange={(e) => setOfiNombre(e.target.value)}
                      placeholder="Ej: Electricidad Gómez"
                      className={campoClase}
                    />
                  </div>

                  <div>
                    <label className={etiquetaClase}>Rubro / Oficio *</label>
                    <input
                      required
                      value={ofiRubro}
                      onChange={(e) => setOfiRubro(e.target.value)}
                      placeholder="Ej: Electricista, Gasista, Plomero, Flete"
                      className={campoClase}
                    />
                  </div>

                  {editandoOficioId && (
                    <div>
                      <label className={etiquetaClase}>Slug de la ficha pública</label>
                      <input
                        value={ofiSlug}
                        onChange={(e) => setOfiSlug(e.target.value)}
                        className={campoClase}
                      />
                    </div>
                  )}

                  <div>
                    <label className={etiquetaClase}>Matrícula (Opcional)</label>
                    <input
                      value={ofiMatricula}
                      onChange={(e) => setOfiMatricula(e.target.value)}
                      placeholder="Ej: Mat. N° 1234"
                      className={campoClase}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={etiquetaClase}>Descripción corta (se muestra en el listado)</label>
                    <textarea
                      rows={2}
                      value={ofiDescripcionCorta}
                      onChange={(e) => setOfiDescripcionCorta(e.target.value)}
                      placeholder="Ej: Instalaciones eléctricas domiciliarias, tableros y urgencias en Nogoyá."
                      className={campoClase}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={etiquetaClase}>Descripción completa (Opcional)</label>
                    <textarea
                      rows={3}
                      value={ofiDescripcionCompleta}
                      onChange={(e) => setOfiDescripcionCompleta(e.target.value)}
                      className={campoClase}
                    />
                  </div>
                </div>
              </Seccion>

              <Seccion titulo="Zona de cobertura, horarios y ubicación en mapa">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={etiquetaClase}>Zona de cobertura</label>
                    <input
                      value={ofiZonaCobertura}
                      onChange={(e) => setOfiZonaCobertura(e.target.value)}
                      placeholder="Nogoyá y zona"
                      className={campoClase}
                    />
                  </div>

                  <div>
                    <label className={etiquetaClase}>Horarios habituales</label>
                    <input
                      value={ofiHorarioTexto}
                      onChange={(e) => setOfiHorarioTexto(e.target.value)}
                      placeholder="Lunes a Sábado"
                      className={campoClase}
                    />
                  </div>
                </div>

                <label className="flex items-center gap-3 text-sm font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ofiUsarMapa}
                    onChange={(e) => setOfiUsarMapa(e.target.checked)}
                    className="w-4 h-4 accent-amber-600"
                  />
                  Marcar ubicación exacta en el mapa (taller, local o base)
                </label>

                {ofiUsarMapa && (
                  <div className="space-y-3">
                    {Number.isFinite(Number(ofiLatitud)) &&
                      Number.isFinite(Number(ofiLongitud)) &&
                      Math.abs(Number(ofiLatitud)) <= 90 &&
                      Math.abs(Number(ofiLongitud)) <= 180 && (
                        <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
                          <SelectorMapa
                            latitud={Number(ofiLatitud)}
                            longitud={Number(ofiLongitud)}
                            colorPin="#d97706"
                            onSeleccionar={(lat, lng) => {
                              setOfiLatitud(lat);
                              setOfiLongitud(lng);
                            }}
                          />
                        </div>
                      )}

                    <p className="text-xs text-gray-500">
                      Hacé clic en el mapa para elegir la ubicación o ingresá las coordenadas manualmente.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={etiquetaClase}>Latitud</label>
                        <input
                          type="number"
                          step="any"
                          value={ofiLatitud}
                          onChange={(e) => setOfiLatitud(e.target.value === '' ? 0 : Number(e.target.value))}
                          className={campoClase}
                        />
                      </div>
                      <div>
                        <label className={etiquetaClase}>Longitud</label>
                        <input
                          type="number"
                          step="any"
                          value={ofiLongitud}
                          onChange={(e) => setOfiLongitud(e.target.value === '' ? 0 : Number(e.target.value))}
                          className={campoClase}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </Seccion>

              <Seccion titulo="Contacto y redes sociales">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={etiquetaClase}>WhatsApp *</label>
                    <input
                      required
                      type="tel"
                      value={ofiWhatsapp}
                      onChange={(e) => setOfiWhatsapp(e.target.value)}
                      placeholder="3435123456"
                      className={campoClase}
                    />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Teléfono llamadas (Opcional)</label>
                    <input
                      type="tel"
                      value={ofiTelefono}
                      onChange={(e) => setOfiTelefono(e.target.value)}
                      className={campoClase}
                    />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Email de contacto (Opcional)</label>
                    <input
                      type="email"
                      value={ofiEmailContacto}
                      onChange={(e) => setOfiEmailContacto(e.target.value)}
                      className={campoClase}
                    />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Instagram</label>
                    <input
                      value={ofiInstagram}
                      onChange={(e) => setOfiInstagram(e.target.value)}
                      className={campoClase}
                    />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Facebook</label>
                    <input
                      value={ofiFacebook}
                      onChange={(e) => setOfiFacebook(e.target.value)}
                      className={campoClase}
                    />
                  </div>
                  <div>
                    <label className={etiquetaClase}>URL Foto de perfil / logo</label>
                    <input
                      value={ofiFotoUrl}
                      onChange={(e) => setOfiFotoUrl(e.target.value)}
                      placeholder="https://..."
                      className={campoClase}
                    />
                  </div>
                </div>
              </Seccion>

              <Seccion titulo="Galería, servicios y medios de pago">
                <p className="text-xs text-gray-500">
                  Ingresá un elemento por línea.
                </p>

                <div>
                  <label className={etiquetaClase}>Galería de trabajos (URLs)</label>
                  <textarea
                    rows={3}
                    value={ofiGaleriaTexto}
                    onChange={(e) => setOfiGaleriaTexto(e.target.value)}
                    placeholder="https://..."
                    className={campoClase}
                  />
                </div>

                <div>
                  <label className={etiquetaClase}>Servicios que realiza</label>
                  <textarea
                    rows={3}
                    value={ofiServiciosTexto}
                    onChange={(e) => setOfiServiciosTexto(e.target.value)}
                    placeholder={'Instalación de aires\nReparaciones en general'}
                    className={campoClase}
                  />
                </div>

                <div>
                  <label className={etiquetaClase}>Medios de pago</label>
                  <textarea
                    rows={2}
                    value={ofiMediosPagoTexto}
                    onChange={(e) => setOfiMediosPagoTexto(e.target.value)}
                    placeholder={'Efectivo\nTransferencia'}
                    className={campoClase}
                  />
                </div>
              </Seccion>

              <Seccion titulo="Modalidad y estado administrativo">
                <label className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={ofiADomicilio}
                    onChange={(e) => setOfiADomicilio(e.target.checked)}
                    className="w-4 h-4 accent-amber-600"
                  />
                  <Home className="w-4 h-4 text-amber-600" /> Trabaja a domicilio
                </label>

                <label className="flex items-center gap-3 text-sm text-rose-600 font-semibold">
                  <input
                    type="checkbox"
                    checked={ofiUrgencias24hs}
                    onChange={(e) => setOfiUrgencias24hs(e.target.checked)}
                    className="w-4 h-4 accent-rose-600"
                  />
                  <Siren className="w-4 h-4" /> Atiende Guardia / Urgencias 24hs
                </label>

                <label className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={ofiAprobado}
                    onChange={(e) => setOfiAprobado(e.target.checked)}
                    className="w-4 h-4"
                  />
                  Oficio aprobado
                </label>

                <label className="flex items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={ofiHabilitadoAdmin}
                    onChange={(e) => setOfiHabilitadoAdmin(e.target.checked)}
                    className="w-4 h-4"
                  />
                  Habilitado por el administrador (visible en el listado público)
                </label>
              </Seccion>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 border-t dark:border-gray-700 pt-4">
                <button
                  type="button"
                  disabled={guardandoOficio}
                  onClick={() => setModalOficioAbierto(false)}
                  className="px-4 py-2.5 border rounded-xl text-sm font-semibold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoOficio}
                  className="px-4 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {guardandoOficio ? 'Guardando...' : 'Guardar oficio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE EDICIÓN COMPLETA DE COMERCIO */}
      {modalEditar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-3xl w-full max-h-[94dvh] overflow-y-auto p-5 sm:p-6 space-y-6 shadow-2xl border border-gray-200 dark:border-gray-700">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                  <Edit className="w-5 h-5 text-brand-600" />
                  Editar comercio / emprendimiento
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  {modalEditar.nombre}
                </p>
              </div>
              <button
                type="button"
                disabled={guardandoEdicion}
                onClick={() => setModalEditar(null)}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorEdicion && (
              <div role="alert" className="p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm">
                {errorEdicion}
              </div>
            )}

            <form onSubmit={handleGuardarEdicion} className="space-y-7">
              <Seccion titulo="Datos generales">
                {/* OPCIÓN EMPRENDIMIENTO */}
                <label
                  className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                    modalEditar.es_emprendimiento
                      ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-400 dark:border-purple-700'
                      : 'bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(modalEditar.es_emprendimiento)}
                    onChange={(e) => actualizarCampo('es_emprendimiento', e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-purple-600 shrink-0"
                  />
                  <div>
                    <span className="text-xs font-extrabold text-purple-800 dark:text-purple-300 flex items-center gap-1.5">
                      <Rocket className="w-3.5 h-3.5 text-purple-600" />
                      Es un Emprendimiento
                    </span>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Se muestra tanto en Comercios como en la pestaña exclusiva de Emprendedores.
                    </p>
                  </div>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={etiquetaClase}>Nombre comercial *</label>
                    <input required value={modalEditar.nombre} onChange={(e) => actualizarCampo('nombre', e.target.value)} className={campoClase} />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Slug de la ficha pública *</label>
                    <input required value={modalEditar.slug} onChange={(e) => actualizarCampo('slug', e.target.value)} className={campoClase} />
                    {slugLimpio(modalEditar.slug) !== modalEditar.slug && (
                      <p className="mt-1 text-[11px] text-gray-500">
                        Se guarda como <b>{slugLimpio(modalEditar.slug) || '—'}</b>. Los links y QR viejos siguen funcionando.
                      </p>
                    )}
                  </div>
                  <div className="sm:col-span-2">
                    <label className={etiquetaClase}>Rubro *</label>
                    <select required value={modalEditar.rubro_id} onChange={(e) => actualizarCampo('rubro_id', e.target.value)} className={campoClase}>
                      <option value="">Seleccioná un rubro</option>
                      <OpcionesRubros rubros={rubrosEdicion} />
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className={etiquetaClase}>Descripción corta</label>
                    <textarea rows={2} value={modalEditar.descripcion_corta ?? ''} onChange={(e) => actualizarCampo('descripcion_corta', e.target.value)} className={campoClase} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={etiquetaClase}>Descripción completa</label>
                    <textarea rows={4} value={modalEditar.descripcion_completa ?? ''} onChange={(e) => actualizarCampo('descripcion_completa', e.target.value)} className={campoClase} />
                  </div>
                </div>
              </Seccion>

              <Seccion titulo="Credenciales y Cuenta del Comercio">
                <div className="p-4 bg-gray-50 dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className={etiquetaClase}>Email Comercial</label>
                      <input
                        type="email"
                        value={modalEditar.email_comercial ?? ''}
                        onChange={(e) => actualizarCampo('email_comercial', e.target.value)}
                        className={campoClase}
                        placeholder="email@comercio.com"
                      />
                      <p className="text-[11px] text-gray-500 mt-1">
                        Cambiarlo acá no cambia el email con el que el comercio inicia sesión.
                      </p>
                    </div>

                    <div>
                      <label className={etiquetaClase}>Cambio Directo de Contraseña</label>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <input
                            type={verClave ? 'text' : 'password'}
                            autoComplete="new-password"
                            value={nuevaPasswordDirecta}
                            onChange={(e) => setNuevaPasswordDirecta(e.target.value)}
                            className={`${campoClase} pr-16`}
                            placeholder="Mínimo 8 caracteres"
                          />
                          <button
                            type="button"
                            onClick={() => setVerClave((v) => !v)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-brand-600 px-1.5 py-1"
                          >
                            {verClave ? 'Ocultar' : 'Ver'}
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={guardandoClave || !nuevaPasswordDirecta}
                          onClick={handleCambiarPasswordDirecta}
                          className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl text-xs whitespace-nowrap disabled:opacity-50 transition shadow-sm"
                        >
                          {guardandoClave ? 'Guardando...' : 'Cambiar Clave'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="border-t dark:border-gray-800 pt-3">
                    <label className={etiquetaClase}>
                      <KeyRound className="w-3.5 h-3.5 inline mr-1 text-amber-500" />
                      Enviar Enlace Temporal de Recuperación (Válido 15 min)
                    </label>
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      <button
                        type="button"
                        disabled={enviandoToken}
                        onClick={handleGenerarLinkRecuperacion}
                        className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5 disabled:opacity-50 transition shadow-sm"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {enviandoToken ? 'Generando…' : 'Generar link'}
                      </button>
                    </div>
                    {errorLink && (
                      <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400 mt-1.5">
                        {errorLink}
                      </p>
                    )}
                    {linkRecuperacion && (
                      <PanelLinkRecuperacion
                        link={linkRecuperacion.link}
                        email={modalEditar.email_comercial}
                        whatsapp={modalEditar.whatsapp}
                        vence={linkRecuperacion.vence}
                        onCerrar={() => setLinkRecuperacion(null)}
                      />
                    )}
                  </div>
                </div>
              </Seccion>

              <Seccion titulo="Dirección y ubicación">
                <div>
                  <label className={etiquetaClase}>Dirección</label>
                  <input value={modalEditar.direccion ?? ''} onChange={(e) => actualizarCampo('direccion', e.target.value)} className={campoClase} />
                </div>

                {Number.isFinite(Number(modalEditar.latitud)) &&
                  Number.isFinite(Number(modalEditar.longitud)) &&
                  Math.abs(Number(modalEditar.latitud)) <= 90 &&
                  Math.abs(Number(modalEditar.longitud)) <= 180 && (
                    <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
                      <SelectorMapa
                        latitud={Number(modalEditar.latitud)}
                        longitud={Number(modalEditar.longitud)}
                        onSeleccionar={(latitud, longitud) => {
                          setModalEditar((actual) =>
                            actual ? { ...actual, latitud, longitud } : actual
                          );
                        }}
                      />
                    </div>
                  )}

                <p className="text-xs text-gray-500">
                  Hacé clic en el mapa para elegir la ubicación. También podés escribir las coordenadas.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={etiquetaClase}>Latitud</label>
                    <input type="number" step="any" required value={modalEditar.latitud ?? ''} onChange={(e) => actualizarCampo('latitud', e.target.value === '' ? 0 : Number(e.target.value))} className={campoClase} />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Longitud</label>
                    <input type="number" step="any" required value={modalEditar.longitud ?? ''} onChange={(e) => actualizarCampo('longitud', e.target.value === '' ? 0 : Number(e.target.value))} className={campoClase} />
                  </div>
                </div>

                <p className="text-xs text-gray-500">
                  Coordenadas seleccionadas: {Number(modalEditar.latitud).toFixed(6)}, {Number(modalEditar.longitud).toFixed(6)}
                </p>
              </Seccion>

              <Seccion titulo="Contacto y redes sociales">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={etiquetaClase}>Teléfono</label>
                    <input value={modalEditar.telefono ?? ''} onChange={(e) => actualizarCampo('telefono', e.target.value)} className={campoClase} />
                  </div>
                  <div>
                    <label className={etiquetaClase}>WhatsApp</label>
                    <input value={modalEditar.whatsapp ?? ''} onChange={(e) => actualizarCampo('whatsapp', e.target.value)} className={campoClase} />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Sitio web</label>
                    <input value={modalEditar.sitio_web ?? ''} onChange={(e) => actualizarCampo('sitio_web', e.target.value)} className={campoClase} />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Instagram</label>
                    <input value={modalEditar.instagram ?? ''} onChange={(e) => actualizarCampo('instagram', e.target.value)} className={campoClase} />
                  </div>
                  <div>
                    <label className={etiquetaClase}>Facebook</label>
                    <input value={modalEditar.facebook ?? ''} onChange={(e) => actualizarCampo('facebook', e.target.value)} className={campoClase} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={etiquetaClase}>URL del logo</label>
                    <input value={modalEditar.logo_url ?? ''} onChange={(e) => actualizarCampo('logo_url', e.target.value)} className={campoClase} />
                  </div>
                </div>
              </Seccion>

              <Seccion titulo="Galería, servicios y medios de pago">
                <p className="text-xs text-gray-500">
                  Ingresá un elemento por línea. Para la galería, colocá una URL de imagen por línea.
                </p>

                <div>
                  <label className={etiquetaClase}>Galería de imágenes</label>
                  <textarea rows={4} value={(modalEditar.galeria_urls ?? []).join('\n')} onChange={(e) => actualizarCampo('galeria_urls', e.target.value.split('\n'))} className={campoClase} placeholder="https://..." />
                </div>

                <div>
                  <label className={etiquetaClase}>Servicios</label>
                  <textarea rows={3} value={(modalEditar.servicios ?? []).join('\n')} onChange={(e) => actualizarCampo('servicios', e.target.value.split('\n'))} className={campoClase} placeholder={'Envíos a domicilio\nAtención personalizada'} />
                </div>

                <div>
                  <label className={etiquetaClase}>Medios de pago</label>
                  <textarea rows={3} value={(modalEditar.medios_pago ?? []).join('\n')} onChange={(e) => actualizarCampo('medios_pago', e.target.value.split('\n'))} className={campoClase} placeholder={'Efectivo\nTransferencia\nTarjeta'} />
                </div>
              </Seccion>

              <Seccion titulo="Estado administrativo">
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={Boolean(modalEditar.aprobado)} onChange={(e) => actualizarCampo('aprobado', e.target.checked)} className="w-4 h-4" />
                  Comercio aprobado
                </label>
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={Boolean(modalEditar.habilitado_admin)} onChange={(e) => actualizarCampo('habilitado_admin', e.target.checked)} className="w-4 h-4" />
                  Habilitado por el administrador (visible en el mapa)
                </label>
              </Seccion>

              <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 border-t dark:border-gray-700 pt-4">
                <button
                  type="button"
                  disabled={guardandoEdicion}
                  onClick={() => setModalEditar(null)}
                  className="px-4 py-2.5 border rounded-xl text-sm font-semibold disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoEdicion}
                  className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {guardandoEdicion ? 'Guardando...' : 'Guardar todos los cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrDe && (
        <div
          className="fixed inset-0 z-[1100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`QR de reseñas de ${qrDe.nombre}`}
          onClick={(e) => e.target === e.currentTarget && setQrDe(null)}
          onKeyDown={(e) => e.key === 'Escape' && setQrDe(null)}
        >
          <div className="bg-white dark:bg-gray-800 rounded-3xl p-5 w-full max-w-xs space-y-3 shadow-2xl border dark:border-gray-700">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-gray-900 dark:text-white truncate">{qrDe.nombre}</p>
              <button type="button" autoFocus onClick={() => setQrDe(null)} aria-label="Cerrar" className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <QrResenasDiferido slug={qrDe.slug} nombre={qrDe.nombre} />
          </div>
        </div>
      )}
    </div>
  );
};