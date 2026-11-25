// src/lib/iconosMapa.ts
//
// Marcadores del mapa hechos con HTML + SVG (L.divIcon), sin imágenes externas:
//   - iconoDeComercio(): pin con el color y el ícono del rubro.
//   - ICONO_OFICIO / iconoDeGuiaUtil(): pines con la misma forma e íconos Lucide.
//   - ICONO_GPS: punto azul con halo, como el de los navegadores GPS.
// Los estilos están en src/index.css (clases .ng-pin y .ng-gps).

import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import L from 'leaflet';
import {
  Bus,
  Car,
  Church,
  Flame,
  Fuel,
  HeartPulse,
  Hospital,
  Landmark,
  Shield,
  Siren,
  Stethoscope,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { VisualRubro } from '@/lib/iconosRubro';

const escapar = (texto: string) =>
  texto.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const nombreDeAtributo = (prop: string) =>
  prop === 'className'
    ? 'class'
    : /^(stroke|fill|clip)[A-Z]/.test(prop)
      ? prop.replace(/[A-Z]/g, (letra) => `-${letra.toLowerCase()}`)
      : prop;

type Props = Record<string, unknown> & { children?: ReactNode };
type ComponenteRenderizable = { render?: (props: Props, ref: null) => ReactNode };

function aTexto(nodo: ReactNode, profundidad = 0): string {
  if (profundidad > 12) throw new Error('Ícono demasiado anidado');
  if (nodo === null || nodo === undefined || typeof nodo === 'boolean') return '';
  if (typeof nodo === 'string' || typeof nodo === 'number') return escapar(String(nodo));
  if (Array.isArray(nodo)) return nodo.map((hijo) => aTexto(hijo, profundidad + 1)).join('');
  if (!isValidElement(nodo)) return '';

  const { type, props } = nodo as ReactElement<Props>;
  if (typeof type === 'string') {
    const atributos = Object.entries(props)
      .filter(([clave, valor]) => clave !== 'children' && (typeof valor === 'string' || typeof valor === 'number'))
      .map(([clave, valor]) => ` ${nombreDeAtributo(clave)}="${escapar(String(valor))}"`)
      .join('');
    return `<${type}${atributos}>${aTexto(props.children, profundidad + 1)}</${type}>`;
  }

  const render =
    typeof type === 'function'
      ? (type as (props: Props) => ReactNode)
      : (type as ComponenteRenderizable).render;
  if (typeof render !== 'function') throw new Error('Tipo de componente no soportado');
  return aTexto(render(props, null), profundidad + 1);
}

const SVG_RESERVA =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="#fff"/></svg>';

export function svgDeIcono(Icono: LucideIcon, opciones: { size: number; color: string; strokeWidth: number }): string {
  try {
    const svg = aTexto(createElement(Icono, { ...opciones, 'aria-hidden': 'true', focusable: 'false' }));
    if (!svg.startsWith('<svg')) throw new Error('El ícono no devolvió un <svg>');
    return svg;
  } catch (error) {
    console.warn('No se pudo dibujar el ícono del marcador:', error);
    return SVG_RESERVA;
  }
}

// ─── Pin de mapa unificado ─────────────────────────────────────────────────
const FORMA_PIN =
  'M18 1.5C9.4 1.5 2.5 8.4 2.5 17c0 11.2 13.3 24.6 14.6 25.9a1.3 1.3 0 0 0 1.8 0C20.2 41.6 33.5 28.2 33.5 17 33.5 8.4 26.6 1.5 18 1.5Z';

const iconosCreados = new Map<string, L.DivIcon>();

export function iconoDePin(clave: string, Icono: LucideIcon, color: string): L.DivIcon {
  const idCache = `${clave}|${color}`;
  let icono = iconosCreados.get(idCache);
  if (!icono) {
    const svgIcono = svgDeIcono(Icono, { size: 18, color: '#ffffff', strokeWidth: 2.25 });
    icono = L.divIcon({
      className: 'ng-pin',
      html:
        `<svg class="ng-pin__forma" xmlns="http://www.w3.org/2000/svg" width="36" height="46" viewBox="0 0 36 46" aria-hidden="true">` +
        `<path d="${FORMA_PIN}" fill="${color}" stroke="#ffffff" stroke-width="2"/></svg>` +
        `<span class="ng-pin__icono">${svgIcono}</span>`,
      iconSize: [36, 46],
      iconAnchor: [18, 45],
      popupAnchor: [0, -40],
    });
    iconosCreados.set(idCache, icono);
  }
  return icono;
}

/** Marcador de un comercio según su rubro. Se crea una sola vez por rubro. */
export function iconoDeComercio(visual: VisualRubro): L.DivIcon {
  return iconoDePin(visual.clave, visual.Icono, visual.color);
}

// ─── Pines de Oficios y Guía Útil ─────────────────────────────────────────
export const ICONO_OFICIO = iconoDePin('Oficio', Wrench, '#d97706');
export const ICONO_GUIA_UTIL = iconoDePin('GuiaUtil', Landmark, '#0284c7');
export const ICONO_GUIA_URGENCIA = iconoDePin('GuiaUrgencia', Siren, '#e11d48');
export const ICONO_GUIA_BOMBEROS = iconoDePin('GuiaBomberos', Flame, '#dc2626');
export const ICONO_GUIA_POLICIA = iconoDePin('GuiaPolicia', Shield, '#1e3a8a');
export const ICONO_GUIA_ESTACION = iconoDePin('GuiaEstacion', Fuel, '#d97706');
export const ICONO_GUIA_REMIS = iconoDePin('GuiaRemis', Car, '#4f46e5');
export const ICONO_GUIA_HOSPITAL = iconoDePin('GuiaHospital', Hospital, '#059669');
export const ICONO_GUIA_CLINICA = iconoDePin('GuiaClinica', Stethoscope, '#0891b2');
export const ICONO_GUIA_SALUD = iconoDePin('GuiaSalud', HeartPulse, '#10b981');
export const ICONO_GUIA_TRANSPORTE = iconoDePin('GuiaTransporte', Bus, '#2563eb');
export const ICONO_GUIA_IGLESIA = iconoDePin('GuiaIglesia', Church, '#7c3aed');

/** Devuelve el pin vectorial adecuado según el nombre y categoría de Guía Útil. */
export function iconoDeGuiaUtil(item: { nombre?: string; categoria: string; urgencia?: boolean }): L.DivIcon {
  const nombre = (item.nombre || '').toLowerCase();
  const cat = (item.categoria || '').toLowerCase();

  // Detección específica por nombre o categoría (Bomberos, Policía, Estaciones, Remises)
  if (nombre.includes('bombero') || cat.includes('bombero')) return ICONO_GUIA_BOMBEROS;
  if (
    nombre.includes('policía') ||
    nombre.includes('policia') ||
    nombre.includes('comisaría') ||
    nombre.includes('comisaria') ||
    nombre.includes('jefatura') ||
    cat.includes('polic')
  ) {
    return ICONO_GUIA_POLICIA;
  }
  if (
    cat.includes('estación') ||
    cat.includes('estacion') ||
    cat.includes('combustible') ||
    nombre.includes('ypf') ||
    nombre.includes('shell') ||
    nombre.includes('axion') ||
    nombre.includes('puma') ||
    nombre.includes('estación de servicio') ||
    nombre.includes('estacion de servicio')
  ) {
    return ICONO_GUIA_ESTACION;
  }
  if (
    cat.includes('remis') ||
    cat.includes('taxi') ||
    nombre.includes('remis') ||
    nombre.includes('taxi') ||
    nombre.includes('radio taxi')
  ) {
    return ICONO_GUIA_REMIS;
  }

  if (item.urgencia || item.categoria === 'Emergencias') return ICONO_GUIA_URGENCIA;

  switch (item.categoria) {
    case 'Hospitales y Sanatorios':
      return ICONO_GUIA_HOSPITAL;
    case 'Clínicas y Consultorios':
      return ICONO_GUIA_CLINICA;
    case 'Salud':
      return ICONO_GUIA_SALUD;
    case 'Estaciones de Servicio':
      return ICONO_GUIA_ESTACION;
    case 'Remises y Taxis':
      return ICONO_GUIA_REMIS;
    case 'Transporte':
      return ICONO_GUIA_TRANSPORTE;
    case 'Iglesias y Culto':
      return ICONO_GUIA_IGLESIA;
    case 'Trámites y Municipio':
    default:
      return ICONO_GUIA_UTIL;
  }
}

// ─── Ubicación del usuario (estilo GPS) ───────────────────────────────────
export const ICONO_GPS = L.divIcon({
  className: 'ng-gps',
  html:
    '<span class="ng-gps__rumbo" aria-hidden="true"></span>' +
    '<span class="ng-gps__halo" aria-hidden="true"></span>' +
    '<span class="ng-gps__punto"></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  popupAnchor: [0, -14],
});

// ─── Pin de evento (ámbar, con estrella) ────────────────────────────────────
const SVG_ESTRELLA =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="#ffffff" aria-hidden="true">' +
  '<path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';

export const ICONO_EVENTO = L.divIcon({
  className: 'ng-pin',
  html:
    `<svg class="ng-pin__forma" xmlns="http://www.w3.org/2000/svg" width="36" height="46" viewBox="0 0 36 46" aria-hidden="true">` +
    `<path d="${FORMA_PIN}" fill="#d97706" stroke="#ffffff" stroke-width="2"/></svg>` +
    `<span class="ng-pin__icono">${SVG_ESTRELLA}</span>`,
  iconSize: [36, 46],
  iconAnchor: [18, 45],
  popupAnchor: [0, -40],
});