import React, { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import {
  destinoQrFicha,
  destinoQrResenas,
  elegirPorSlugLimpio,
  patronSlugLimpio,
  slugLimpio,
} from '@/lib/rutasQr';

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ResolverQr: React.FC<{ irAResenas: boolean }> = ({ irAResenas }) => {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();

  useEffect(() => {
    const resolver = async () => {
      if (!slug) {
        navigate('/', { replace: true });
        return;
      }

      const limpio = slugLimpio(slug);

      // 1. Si viene con prefijo guia- (ej: /n/guia-hospital-san-blas o /n/guia-<uuid>)
      if (limpio.startsWith('guia-')) {
        const key = limpio.replace(/^guia-/, '');

        if (ES_UUID.test(key)) {
          navigate(`/guia/${encodeURIComponent(key)}`, { replace: true });
          return;
        }

        const { data: guias } = await supabase
          .from('guia_util')
          .select('id, nombre');

        const encontrada =
          (guias ?? []).find((g) => normalizarTexto(g.nombre) === normalizarTexto(key)) ??
          (guias ?? []).find((g) => normalizarTexto(g.nombre).includes(normalizarTexto(key)));

        if (encontrada) {
          navigate(`/guia/${encodeURIComponent(encontrada.id)}`, { replace: true });
          return;
        }

        navigate(`/guia/${encodeURIComponent(key)}`, { replace: true });
        return;
      }

      // 2. Buscar en Comercios / Emprendimientos (slug limpio o ID)
      const filtroComercio = ES_UUID.test(slug)
        ? `slug.ilike.${patronSlugLimpio(limpio)},id.eq.${slug}`
        : `slug.ilike.${patronSlugLimpio(limpio)}`;

      const { data: comercios } = await supabase
        .from('comercios')
        .select('id, slug')
        .or(filtroComercio)
        .limit(10);

      const comercioMatch =
        elegirPorSlugLimpio(comercios, limpio) ?? comercios?.[0] ?? null;

      if (comercioMatch) {
        const destino = irAResenas
          ? destinoQrResenas(comercioMatch.slug || comercioMatch.id)
          : destinoQrFicha(comercioMatch.slug || comercioMatch.id);
        navigate(destino, { replace: true });
        return;
      }

      // 3. Buscar en Oficios (slug limpio o ID)
      const filtroOficio = ES_UUID.test(slug)
        ? `slug.ilike.${patronSlugLimpio(limpio)},id.eq.${slug}`
        : `slug.ilike.${patronSlugLimpio(limpio)}`;

      const { data: oficios } = await supabase
        .from('oficios')
        .select('id, slug')
        .or(filtroOficio)
        .limit(10);

      const oficioMatch =
        elegirPorSlugLimpio(oficios, limpio) ?? oficios?.[0] ?? null;

      if (oficioMatch) {
        navigate(`/oficio/${oficioMatch.slug || oficioMatch.id}`, { replace: true });
        return;
      }

      // 4. Buscar en Guía Útil sin prefijo (por UUID o por nombre normalizado)
      if (ES_UUID.test(slug)) {
        const { data: guia } = await supabase
          .from('guia_util')
          .select('id')
          .eq('id', slug)
          .maybeSingle();

        if (guia?.id) {
          navigate(`/guia/${encodeURIComponent(guia.id)}`, { replace: true });
          return;
        }
      } else {
        const { data: guias } = await supabase
          .from('guia_util')
          .select('id, nombre');

        const encontrada =
          (guias ?? []).find((g) => normalizarTexto(g.nombre) === normalizarTexto(limpio)) ??
          (guias ?? []).find((g) => normalizarTexto(g.nombre).includes(normalizarTexto(limpio)));

        if (encontrada) {
          navigate(`/guia/${encodeURIComponent(encontrada.id)}`, { replace: true });
          return;
        }
      }

      navigate('/', { replace: true });
    };

    void resolver();
  }, [slug, irAResenas, navigate]);

  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-9 h-9 border-4 border-brand-600 border-t-transparent rounded-full animate-spin mb-3" />
      <p className="text-sm font-bold text-gray-800 dark:text-gray-100">
        Abriendo ficha en NOGOYORK...
      </p>
    </div>
  );
};

export const QrResenasRedireccion: React.FC = () => <ResolverQr irAResenas={true} />;
export const QrFichaRedireccion: React.FC = () => <ResolverQr irAResenas={false} />;