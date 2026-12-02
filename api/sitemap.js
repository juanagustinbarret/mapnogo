// api/sitemap.js
export default async function handler(req, res) {
  const baseUrl = 'https://nogoyork.com';
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;

  const paginasEstaticas = [
    { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${baseUrl}/guia-util-nogoya`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/promociones`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/emprendimientos`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/oficios`, changefreq: 'daily', priority: '0.9' },
    { loc: `${baseUrl}/empleos`, changefreq: 'daily', priority: '0.8' },
    { loc: `${baseUrl}/urgencias`, changefreq: 'daily', priority: '0.8' },
  ];

  let urlsDinamicas = [];

  if (supabaseUrl && supabaseKey) {
    const headers = {
      apikey: supabaseKey,
      Authorization: `Bearer ${supabaseKey}`,
    };

    try {
      const [resComercios, resOficios, resGuia] = await Promise.all([
        fetch(
          `${supabaseUrl}/rest/v1/comercios?select=slug,updated_at,created_at&aprobado=eq.true&habilitado_admin=eq.true`,
          { headers }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/oficios?select=slug,updated_at,created_at&aprobado=eq.true&habilitado_admin=eq.true`,
          { headers }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/guia_util?select=id,updated_at,created_at&visible=neq.false`,
          { headers }
        ),
      ]);

      if (resComercios.ok) {
        const comercios = await resComercios.json();
        for (const c of comercios) {
          if (!c.slug) continue;
          const fecha = c.updated_at || c.created_at;
          urlsDinamicas.push({
            loc: `${baseUrl}/comercio/${encodeURIComponent(c.slug)}`,
            lastmod: fecha ? new Date(fecha).toISOString() : undefined,
            changefreq: 'weekly',
            priority: '0.8',
          });
        }
      }

      if (resOficios.ok) {
        const oficios = await resOficios.json();
        for (const o of oficios) {
          if (!o.slug) continue;
          const fecha = o.updated_at || o.created_at;
          urlsDinamicas.push({
            loc: `${baseUrl}/oficio/${encodeURIComponent(o.slug)}`,
            lastmod: fecha ? new Date(fecha).toISOString() : undefined,
            changefreq: 'weekly',
            priority: '0.8',
          });
        }
      }

      if (resGuia.ok) {
        const guia = await resGuia.json();
        for (const g of guia) {
          if (!g.id) continue;
          const fecha = g.updated_at || g.created_at;
          urlsDinamicas.push({
            loc: `${baseUrl}/guia/${encodeURIComponent(g.id)}`,
            lastmod: fecha ? new Date(fecha).toISOString() : undefined,
            changefreq: 'monthly',
            priority: '0.7',
          });
        }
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