import React from 'react';
import { BrowserRouter, Routes, Route, useSearchParams } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { QrFichaRedireccion, QrResenasRedireccion } from '@/pages/QrRedireccion';
import { HomeExplorerPage } from '@/pages/HomeExplorerPage';
import { CommerceDetailPage } from '@/pages/CommerceDetailPage';
import { GuiaUtilDetailPage } from '@/pages/GuiaUtilDetailPage';
import { diferida } from '@/components/CargaDiferida';
import { ScrollToTopButton } from '@/components/ScrollToTopButton';
import { OfflineIndicator } from '@/components/OfflineIndicator';

const GuiaUtilPage = diferida(() => import('@/pages/GuiaUtilPage'), 'GuiaUtilPage');
const PanelComercio = diferida(() => import('@/pages/PanelComercio'), 'PanelComercio');
const AdminDashboardPage = diferida(() => import('@/pages/AdminDashboardPage'), 'AdminDashboardPage');
const AdminNewCommercePage = diferida(() => import('@/pages/AdminNewCommercePage'), 'AdminNewCommercePage');
const AdminPaymentsPage = diferida(() => import('@/pages/AdminPaymentsPage'), 'AdminPaymentsPage');
const AdminExpirationsPage = diferida(() => import('@/pages/AdminExpirationsPage'), 'AdminExpirationsPage');
const AdminSettingsPage = diferida(() => import('@/pages/AdminSettingsPage'), 'AdminSettingsPage');
const AdminModeracionPage = diferida(() => import('@/pages/AdminModeracionPage'), 'AdminModeracionPage');
const TerminosPage = diferida(() => import('@/pages/TerminosPage'), 'TerminosPage');
const PrivacidadPage = diferida(() => import('@/pages/PrivacidadPage'), 'PrivacidadPage');
const BajaPage = diferida(() => import('@/pages/BajaPage'), 'BajaPage');
const PromotionsPage = diferida(() => import('@/pages/PromotionsPage'), 'PromotionsPage');
const EmpleosPage = diferida(() => import('@/pages/EmpleosPage'), 'EmpleosPage');
const OficiosPage = diferida(() => import('@/pages/OficiosPage'), 'OficiosPage');
const EmprendimientosPage = diferida(() => import('@/pages/EmprendimientosPage'), 'EmprendimientosPage');
const OficioDetailPage = diferida(() => import('@/pages/OficioDetailPage'), 'OficioDetailPage');
const UrgenciasPage = diferida(() => import('@/pages/UrgenciasPage'), 'UrgenciasPage');
const FavoritesPage = diferida(() => import('@/pages/FavoritesPage'), 'FavoritesPage');
const MerchantLoginPage = diferida(() => import('@/pages/MerchantLoginPage'), 'MerchantLoginPage');
const AdminLoginPage = diferida(() => import('@/pages/AdminLoginPage'), 'AdminLoginPage');
const ResetPasswordPage = diferida(() => import('@/pages/ResetPasswordPage'), 'ResetPasswordPage');
const AdminSolicitudesPasswordPage = diferida(() => import('@/pages/admin/AdminSolicitudesPasswordPage'), 'AdminSolicitudesPasswordPage');

const RutaRaiz: React.FC = () => {
  const [searchParams] = useSearchParams();
  const guiaId = searchParams.get('guia');

  if (guiaId) {
    return <GuiaUtilDetailPage idDirecto={guiaId} />;
  }

  return <HomeExplorerPage />;
};

export const App: React.FC = () => {
  // El service worker lo registra vite-plugin-pwa (registerSW.js, vite.config.ts)
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col justify-between bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 relative">
            <div>
              <Navbar />
              <Routes>
                {/* Rutas Públicas */}
                <Route path="/" element={<RutaRaiz />} />
                <Route path="/guia-util-nogoya" element={<GuiaUtilPage />} />
                <Route path="/guia/:id" element={<GuiaUtilDetailPage />} />
                <Route path="/comercio/:slug" element={<CommerceDetailPage />} />
                <Route path="/n/:slug/resenas" element={<QrResenasRedireccion />} />
                <Route path="/n/:slug" element={<QrFichaRedireccion />} />
                <Route path="/promociones" element={<PromotionsPage />} />
                <Route path="/empleos" element={<EmpleosPage />} />
                <Route path="/oficios" element={<OficiosPage />} />
                <Route path="/emprendimientos" element={<EmprendimientosPage />} />
                <Route path="/oficio/:slug" element={<OficioDetailPage />} />
                <Route path="/urgencias" element={<UrgenciasPage />} />
                <Route path="/favoritos" element={<FavoritesPage />} />
                <Route path="/terminos" element={<TerminosPage />} />
                <Route path="/privacidad" element={<PrivacidadPage />} />
                <Route path="/baja" element={<BajaPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                {/* Logins Separados */}
                <Route path="/login" element={<MerchantLoginPage />} />
                <Route path="/admin/login" element={<AdminLoginPage />} />

                {/* Rutas Comerciante */}
                {['/panel', '/panel/perfil'].map((ruta) => (
                  <Route
                    key={ruta}
                    path={ruta}
                    element={
                      <ProtectedRoute allowedRoles={['comerciante', 'admin']}>
                        <PanelComercio />
                      </ProtectedRoute>
                    }
                  />
                ))}

                {/* Rutas Administrador */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/comercios/nuevo"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminNewCommercePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/pagos"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminPaymentsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/vencimientos"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminExpirationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/solicitudes-password"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminSolicitudesPasswordPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/moderacion"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminModeracionPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/configuracion"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <AdminSettingsPage />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </div>

            {/* Componente flotante de estado offline y sincronización */}
            <OfflineIndicator />
            {/* Botón flotante global presente en absolutamente todas las pantallas */}
            <ScrollToTopButton />
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;