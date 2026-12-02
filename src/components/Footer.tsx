import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Instagram, Mail } from 'lucide-react';
import { CONTACTO } from '@/lib/contacto';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 py-8">
      <div className="max-w-7xl mx-auto px-4 text-center text-sm text-gray-500 dark:text-gray-400 space-y-3">
        <div className="flex items-center justify-center gap-1 font-semibold text-gray-900 dark:text-white">
          <MapPin className="w-4 h-4 text-brand-500" /> NOGOYORK - Nogoyá — Entre Ríos
        </div>

        <nav
          aria-label="Información legal y contacto"
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs"
        >
          <Link to="/terminos" className="hover:text-brand-600 hover:underline">
            Términos y condiciones
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/privacidad" className="hover:text-brand-600 hover:underline">
            Privacidad
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/terminos#suscripciones" className="hover:text-brand-600 hover:underline">
            Contratos de adhesión - Ley N° 24.240 de Defensa del Consumidor
          </Link>
          <span aria-hidden="true">·</span>
          <a
            href={CONTACTO.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium hover:text-brand-600 hover:underline"
          >
            <Instagram className="w-3.5 h-3.5" />
            <span>Soporte: @{CONTACTO.instagramSoporte}</span>
          </a>
        </nav>

        {/* Disposición 954/2025: a simple vista y sin registro previo + contacto por correo */}
        <nav
          aria-label="Baja, arrepentimiento y contacto"
          className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold"
        >
          <Link
            to="/baja"
            className="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-700 hover:border-brand-500 hover:text-brand-600"
          >
            BOTÓN DE BAJA DE SERVICIO
          </Link>
          <Link
            to="/baja?tipo=arrepentimiento"
            className="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-700 hover:border-brand-500 hover:text-brand-600"
          >
            BOTÓN DE ARREPENTIMIENTO
          </Link>
          <a
            href={`mailto:${CONTACTO.emailSoporte}`}
            aria-label="Enviar correo de soporte"
            className="px-2.5 py-1 rounded-lg border border-gray-300 dark:border-gray-700 hover:border-brand-500 hover:text-brand-600 inline-flex items-center gap-1.5"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>MAIL</span>
          </a>
        </nav>

        <p>© {new Date().getFullYear()} NOGOYORK. Todos los derechos reservados.</p>
      </div>
    </footer>
  );
};