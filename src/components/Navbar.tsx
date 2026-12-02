import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { LogoNogoyork } from '@/components/LogoNogoyork';
import { BuscadorGlobal } from '@/components/BuscadorGlobal';
import {
  Sun,
  Moon,
  LogOut,
  Store,
  Menu,
  X,
  LayoutDashboard,
  Home,
  Tag,
  Briefcase,
  Wrench,
  Siren,
  Heart,
  Shield,
  AlertTriangle,
  Search,
  Rocket,
  ShieldAlert,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';

export const Navbar: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const { user, profile, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmExitTarget, setConfirmExitTarget] = useState<string | null>(null);
  const [cantFavoritos, setCantFavoritos] = useState(0);

  const navigate = useNavigate();
  const location = useLocation();
  const isAdminArea = location.pathname.startsWith('/admin');
  const isEmprendimientosPage = location.pathname === '/emprendimientos';
  const isGuiaUtilPage = location.pathname === '/guia-util-nogoya';

  useEffect(() => {
    const actualizarFavoritos = () => {
      try {
        const favs: string[] = JSON.parse(localStorage.getItem('nogoyork_favoritos') || '[]');
        setCantFavoritos(favs.length);
      } catch {
        setCantFavoritos(0);
      }
    };

    actualizarFavoritos();
    window.addEventListener('storage', actualizarFavoritos);
    const interval = setInterval(actualizarFavoritos, 1000);

    return () => {
      window.removeEventListener('storage', actualizarFavoritos);
      clearInterval(interval);
    };
  }, [location.pathname]);

  const handleNavigation = (targetPath: string) => {
    setMobileMenuOpen(false);
    if (isAdminArea && !targetPath.startsWith('/admin')) {
      setConfirmExitTarget(targetPath);
    } else {
      if (location.pathname === targetPath) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate(targetPath);
        window.scrollTo(0, 0);
      }
    }
  };

  const confirmAndNavigate = () => {
    if (confirmExitTarget) {
      const target = confirmExitTarget;
      setConfirmExitTarget(null);
      if (location.pathname === target) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        navigate(target);
        window.scrollTo(0, 0);
      }
    }
  };

  const handleSignOut = async () => {
    await signOut();
    setMobileMenuOpen(false);
    navigate('/');
    window.scrollTo(0, 0);
  };

  const abrirBuscadorBoton = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">

          <button
            onClick={() => handleNavigation('/')}
            className="flex items-center gap-2 text-emerald-700 font-extrabold text-xl tracking-tight shrink-0 hover:opacity-90 transition cursor-pointer"
            aria-label="NOGOYORK, ir al inicio"
          >
            <LogoNogoyork className="w-8 h-8 shrink-0" />
            <span>NOGO<span className="text-red-600 dark:text-red-500">YORK</span></span>
          </button>

          {/* BOTÓN DE BÚSQUEDA GLOBAL RÁPIDA (Ctrl+K) */}
          <button
            onClick={abrirBuscadorBoton}
            className="hidden sm:flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-xl border border-gray-200 dark:border-gray-700 transition"
            title="Buscar en todo NOGOYORK (Ctrl + K)"
          >
            <Search className="w-3.5 h-3.5 text-gray-400" />
            <span>Buscar en NOGOYORK...</span>
            <kbd className="hidden xl:inline-block px-1.5 py-0.5 text-[10px] bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded text-gray-400 font-mono">Ctrl K</kbd>
          </button>

          {/* NAVEGACIÓN ESCRITORIO */}
          <div className="hidden lg:flex items-center gap-1.5">
            <button onClick={() => handleNavigation('/')} className="text-xs font-semibold text-gray-700 dark:text-gray-200 hover:text-emerald-600 flex items-center gap-1 px-2 py-1 cursor-pointer">
              <Home className="w-3.5 h-3.5" /> Mapa
            </button>
            <button
              onClick={() => handleNavigation('/guia-util-nogoya')}
              aria-current={isGuiaUtilPage ? 'page' : undefined}
              className={`text-xs font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                isGuiaUtilPage
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-sky-600 dark:text-sky-400 hover:text-sky-700 bg-sky-50 dark:bg-sky-950/30'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" /> Guía Útil
            </button>
            <button
              onClick={() => handleNavigation('/emprendimientos')}
              aria-current={isEmprendimientosPage ? 'page' : undefined}
              className={`text-xs font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                isEmprendimientosPage
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'text-purple-600 dark:text-purple-400 hover:text-purple-700 bg-purple-50 dark:bg-purple-950/30'
              }`}
            >
              <Rocket className="w-3.5 h-3.5" /> Emprendimientos
            </button>
            <button onClick={() => handleNavigation('/promociones')} className="text-xs font-semibold text-amber-600 hover:text-amber-700 flex items-center gap-1 bg-amber-50 dark:bg-amber-950/30 px-2.5 py-1 rounded-lg cursor-pointer">
              <Tag className="w-3.5 h-3.5" /> Ofertas
            </button>
            <button onClick={() => handleNavigation('/oficios')} className="text-xs font-semibold text-orange-600 hover:text-orange-700 flex items-center gap-1 bg-orange-50 dark:bg-orange-950/30 px-2.5 py-1 rounded-lg cursor-pointer">
              <Wrench className="w-3.5 h-3.5" /> Oficios
            </button>
            <button onClick={() => handleNavigation('/empleos')} className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 bg-blue-50 dark:bg-blue-950/30 px-2.5 py-1 rounded-lg cursor-pointer">
              <Briefcase className="w-3.5 h-3.5" /> Empleos
            </button>
            <button onClick={() => handleNavigation('/urgencias')} className="text-xs font-bold text-red-600 hover:text-red-700 flex items-center gap-1 bg-red-50 dark:bg-red-950/40 px-2.5 py-1 rounded-lg border border-red-200/70 dark:border-red-900/50 cursor-pointer">
              <Siren className="w-3.5 h-3.5" /> 24hs
            </button>
            <button onClick={() => handleNavigation('/favoritos')} className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 bg-rose-50 dark:bg-rose-950/30 px-2.5 py-1 rounded-lg cursor-pointer">
              <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
              Favoritos {cantFavoritos > 0 && <span className="ml-0.5 bg-rose-500 text-white px-1.5 py-0.2 rounded-full text-[10px] font-bold">{cantFavoritos}</span>}
            </button>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition cursor-pointer"
              aria-label="Cambiar tema"
            >
              {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5 text-amber-400" />}
            </button>

            {user ? (
              <div className="flex items-center gap-2 ml-1 pl-2 border-l border-gray-200 dark:border-gray-700">
                {profile?.rol === 'admin' ? (
                  <>
                    <button
                      onClick={() => handleNavigation('/admin')}
                      className="px-3 py-1.5 text-xs font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl flex items-center gap-1 cursor-pointer"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-emerald-600" /> Admin
                    </button>
                    <button
                      onClick={() => handleNavigation('/panel')}
                      className="px-3 py-1.5 text-xs font-bold text-blue-700 bg-blue-50 dark:bg-blue-950/40 rounded-xl flex items-center gap-1 cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5" /> Panel
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => handleNavigation('/panel')}
                    className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl flex items-center gap-1 shadow-sm cursor-pointer"
                  >
                    <Store className="w-3.5 h-3.5" /> Mi Negocio
                  </button>
                )}

                <button onClick={handleSignOut} className="text-gray-500 hover:text-red-600 p-2 rounded-xl cursor-pointer" title="Cerrar Sesión" aria-label="Cerrar sesión">
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 ml-1 pl-2 border-l border-gray-200 dark:border-gray-700">
                <Link
                  to="/login"
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition"
                >
                  <Store className="w-3.5 h-3.5" /> Comercios
                </Link>
                <Link
                  to="/admin/login"
                  className="px-2.5 py-1.5 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 rounded-xl text-xs font-bold inline-flex items-center gap-1 transition"
                >
                  <Shield className="w-3.5 h-3.5 text-emerald-600" /> Admin
                </Link>
              </div>
            )}
          </div>

          {/* MENÚ MÓVIL */}
          <div className="flex items-center gap-2 lg:hidden">
            <button onClick={abrirBuscadorBoton} className="p-2 text-gray-500" aria-label="Abrir buscador">
              <Search className="w-5 h-5" />
            </button>
            <button onClick={toggleTheme} className="p-2 text-gray-500" aria-label="Cambiar tema">
              {theme === 'light' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5 text-amber-400" />}
            </button>
            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 text-gray-700 dark:text-gray-200" aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"} aria-expanded={mobileMenuOpen}>
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* DESPLEGABLE MÓVIL */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 px-4 pt-2 pb-6 space-y-3">
            <button onClick={() => handleNavigation('/')} className="w-full text-left flex items-center gap-2 py-2 px-2 text-sm font-medium text-gray-800 dark:text-gray-200">
              <Home className="w-4 h-4 text-emerald-600" /> Mapa Público
            </button>
            <button
              onClick={() => handleNavigation('/guia-util-nogoya')}
              className={`w-full text-left flex items-center gap-2 py-2 px-2 rounded-lg text-sm font-semibold ${
                isGuiaUtilPage
                  ? 'bg-sky-600 text-white'
                  : 'text-sky-600 dark:text-sky-400'
              }`}
            >
              <ShieldAlert className="w-4 h-4" /> Guía Útil Nogoyá
            </button>
            <button
              onClick={() => handleNavigation('/emprendimientos')}
              className={`w-full text-left flex items-center gap-2 py-2 px-2 rounded-lg text-sm font-semibold ${
                isEmprendimientosPage
                  ? 'bg-purple-600 text-white'
                  : 'text-purple-600 dark:text-purple-400'
              }`}
            >
              <Rocket className="w-4 h-4" /> Emprendimientos
            </button>
            <button onClick={() => handleNavigation('/promociones')} className="w-full text-left flex items-center gap-2 py-2 px-2 text-sm font-medium text-amber-600">
              <Tag className="w-4 h-4" /> Ofertas & Promociones
            </button>
            <button onClick={() => handleNavigation('/oficios')} className="w-full text-left flex items-center gap-2 py-2 px-2 text-sm font-medium text-orange-600">
              <Wrench className="w-4 h-4" /> Oficios & Servicios
            </button>
            <button onClick={() => handleNavigation('/empleos')} className="w-full text-left flex items-center gap-2 py-2 px-2 text-sm font-medium text-blue-600">
              <Briefcase className="w-4 h-4" /> Ofertas Laborales
            </button>
            <button onClick={() => handleNavigation('/urgencias')} className="w-full text-left flex items-center gap-2 py-2 px-2 text-sm font-bold text-red-600">
              <Siren className="w-4 h-4" /> De Guardia / Urgencias 24hs
            </button>
            <button onClick={() => handleNavigation('/favoritos')} className="w-full text-left flex items-center justify-between py-2 px-2 text-sm font-medium text-rose-600">
              <span className="flex items-center gap-2">
                <Heart className="w-4 h-4 fill-rose-500" /> Mis Favoritos
              </span>
              {cantFavoritos > 0 && <span className="bg-rose-500 text-white px-2 py-0.5 rounded-full text-xs font-bold">{cantFavoritos}</span>}
            </button>

            <div className="pt-3 border-t border-gray-100 dark:border-gray-800 space-y-2">
              {user ? (
                <>
                  {profile?.rol === 'admin' ? (
                    <>
                      <button
                        onClick={() => handleNavigation('/admin')}
                        className="w-full py-2.5 bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 font-bold text-xs rounded-xl flex items-center justify-center gap-2"
                      >
                        <LayoutDashboard className="w-4 h-4 text-emerald-600" /> Panel Administración
                      </button>
                      <button
                        onClick={() => handleNavigation('/panel')}
                        className="w-full py-2.5 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-bold text-xs rounded-xl flex items-center justify-center gap-2"
                      >
                        <Store className="w-4 h-4" /> Panel de mi Comercio
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => handleNavigation('/panel')}
                      className="w-full py-2.5 bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2"
                    >
                      <Store className="w-4 h-4" /> Panel de mi Comercio
                    </button>
                  )}

                  <button
                    onClick={handleSignOut}
                    className="w-full py-2.5 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 font-bold text-xs rounded-xl flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" /> Cerrar Sesión
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => handleNavigation('/login')}
                    className="w-full py-2.5 bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2"
                  >
                    <Store className="w-4 h-4" /> Panel Comercio
                  </button>
                  <button
                    onClick={() => handleNavigation('/admin/login')}
                    className="w-full py-2.5 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 font-bold text-xs rounded-xl flex items-center justify-center gap-2"
                  >
                    <Shield className="w-4 h-4 text-emerald-600" /> Acceso Administrador
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* COMPONENTE BUSCADOR GLOBAL MODAL (CMD/CTRL+K) */}
      <BuscadorGlobal />

      {/* MODAL SALIR DEL ADMIN */}
      {confirmExitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl border border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" /> Salir del Panel Admin
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              ¿Deseás salir de la zona de administración para ir al sitio público?
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setConfirmExitTarget(null)}
                className="px-4 py-2 border rounded-lg text-sm font-semibold cursor-pointer"
              >
                Permanecer
              </button>
              <button
                onClick={confirmAndNavigate}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold cursor-pointer"
              >
                Ir al Sitio
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};