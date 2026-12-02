import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Check, X, Star, MessageSquare, RefreshCw } from 'lucide-react';

interface ResenaPendiente {
  id: string;
  comercio_id: string;
  autor_nombre?: string;
  estrellas: number;
  comentario?: string;
  created_at: string;
  comercios?: { nombre: string; slug: string } | null;
}

export const AdminModerarResenasPendientes: React.FC = () => {
  const [pendientes, setPendientes] = useState<ResenaPendiente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);

  const cargarPendientes = async () => {
    setCargando(true);
    const { data, error } = await supabase
      .from('resenas')
      .select('id, comercio_id, autor_nombre, estrellas, comentario, created_at, comercios(nombre, slug)')
      .eq('estado', 'pendiente')
      .order('created_at', { ascending: true });

    if (!error && data) {
      setPendientes(data as unknown as ResenaPendiente[]);
    }
    setCargando(false);
  };

  useEffect(() => {
    cargarPendientes();
  }, []);

  const handleAprobar = async (id: string) => {
    setProcesandoId(id);
    const { error } = await supabase
      .from('resenas')
      .update({ estado: 'aprobado' })
      .eq('id', id);

    setProcesandoId(null);
    if (error) {
      alert('Error al aprobar la reseña: ' + error.message);
    } else {
      setPendientes((prev) => prev.filter((r) => r.id !== id));
    }
  };

  const handleRechazar = async (id: string) => {
    if (!confirm('¿Rechazar y eliminar esta reseña pendiente?')) return;
    setProcesandoId(id);
    const { error } = await supabase
      .from('resenas')
      .delete()
      .eq('id', id);

    setProcesandoId(null);
    if (error) {
      alert('Error al rechazar la reseña: ' + error.message);
    } else {
      setPendientes((prev) => prev.filter((r) => r.id !== id));
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b dark:border-gray-700 pb-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-amber-600" />
          <h3 className="font-bold text-base text-gray-900 dark:text-white">
            Reseñas pendientes de aprobación ({pendientes.length})
          </h3>
        </div>
        <button
          type="button"
          onClick={cargarPendientes}
          className="px-3 py-1.5 text-xs font-bold rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 inline-flex items-center gap-1"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Actualizar
        </button>
      </div>

      {cargando ? (
        <p className="text-xs text-gray-500">Cargando reseñas pendientes...</p>
      ) : pendientes.length === 0 ? (
        <p className="text-xs text-gray-500 py-4 text-center">
          No hay reseñas pendientes de revisión.
        </p>
      ) : (
        <div className="space-y-3">
          {pendientes.map((r) => (
            <div
              key={r.id}
              className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 flex flex-col sm:flex-row justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-extrabold text-gray-900 dark:text-white">
                    {r.comercios?.nombre || 'Comercio'}
                  </span>
                  <span className="text-gray-400">·</span>
                  <span className="font-semibold text-gray-700 dark:text-gray-300">
                    {r.autor_nombre || 'Vecino'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                    {r.estrellas} <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  </span>
                </div>
                {r.comentario && (
                  <p className="text-xs text-gray-700 dark:text-gray-300 mt-1">{r.comentario}</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={procesandoId === r.id}
                  onClick={() => handleAprobar(r.id)}
                  className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" /> Aprobar
                </button>
                <button
                  type="button"
                  disabled={procesandoId === r.id}
                  onClick={() => handleRechazar(r.id)}
                  className="px-3 py-2 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" /> Rechazar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};