// api/sitemap.js
export default async function handler(req, res) {
  const baseUrl = 'https://nogoyork.com';
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  // Páginas estáticas principales de la app
  const paginasEstaticas = [
    { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
  ];

  let urlsDinamicas = [];

  if (supabaseUrl && supabaseKey) {
    try {
      // Ajustá el nombre de tu tabla ("comercios") y columnas ("id,slug,updated_at") si se llaman distinto
      const response = await fetch(
        `${supabaseUrl}/rest/v1/comercios?select=id,slug,updated_at&activo=eq.true`,
        {
          headers: {
            apikey: supabaseKey,
            Authorization: `Bearer ${supabaseKey}`,
          },
        }
      );

      if (response.ok) {
        const registros = await response.json();
        urlsDinamicas = registros.map((item) => {
          // Ajustá esta ruta a la misma URL que usan tus QR / enlaces compartidos:
          // Ejemplo A (con slug): `${baseUrl}/comercio/${item.slug}`
          // Ejemplo B (con query param): `${baseUrl}/?comercio=${item.id}`
          const identificador = item.slug || item.id;
          const loc = `${baseUrl}/?comercio=${encodeURIComponent(identificador)}`;

          return {
            loc,
            lastmod: item.updated_at ? new Date(item.updated_at).toISOString() : undefined,
            changefreq: 'weekly',
            priority: '0.8',
          };
        });
      }
    } catch (error) {
      console.error('[sitemap] Error consultando Supabase:', error);
    }
  }

  const todasLasUrls = [...paginasEstaticas, ...urlsDinamicas];

  const escaparXml = (str) =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${todasLasUrls
  .map(
    (u) => `  <url>
    <loc>${escaparXml(u.loc)}</loc>${
      u.lastmod ? `\n    <lastmod>${escaparXml(u.lastmod)}</lastmod>` : ''
    }
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(xml);
}