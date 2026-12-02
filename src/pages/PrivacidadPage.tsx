import React from 'react';
import { LegalLayout, Lista, P, type SeccionLegal } from '@/components/LegalLayout';
import { CONTACTO, nombreResponsable, textoContacto } from '@/lib/contacto';

// Revisado contra: Ley 25.326 y su decreto 1558/2001.
// Leyenda obligatoria: Res. AAIP 14/2018.

const contacto = textoContacto;

const SECCIONES: SeccionLegal[] = [
  {
    id: 'responsable',
    titulo: 'Quién es responsable de tus datos',
    contenido: (
      <P>
        Responsables de la base de datos: {nombreResponsable()}
        {CONTACTO.cuit && ` (CUIT ${CONTACTO.cuit})`}
        {CONTACTO.domicilio && `, con domicilio en ${CONTACTO.domicilio}`}, {CONTACTO.ciudad}. Podés contactarnos por{' '}
        {contacto()} (o tocando los botones al pie de esta página). Tratamos los datos según la Ley 25.326 de Protección
        de los Datos Personales, su decreto reglamentario 1558/2001 y el Convenio 108+ (Ley 27.699).
      </P>
    ),
  },
  {
    id: 'datos',
    titulo: 'Qué datos usamos y para qué',
    contenido: (
      <>
        <P><b>Si visitás el mapa (sin cuenta):</b></P>
        <Lista
          items={[
            <><b>Tu ubicación</b>, solo si tocás "Usar mi ubicación": se usa en tu dispositivo para mostrar distancias y ordenar por cercanía. No la guardamos. Para mostrar el nombre de tu calle, las coordenadas se consultan a OpenStreetMap (Nominatim).</>,
            <><b>Un identificador anónimo</b> generado en tu navegador, junto con las visitas a fichas y los toques en "WhatsApp" y "Cómo llegar". Sirve para darle estadísticas a cada comercio sin contar dos veces a la misma persona. No incluye tu nombre ni tu teléfono.</>,
            <><b>Reseñas y reportes</b> que escribas: el nombre que pongas, la calificación y el texto. Las reseñas se muestran públicamente con ese nombre. Para evitar reseñas repetidas guardamos una huella cifrada de tu conexión (no tu dirección IP), que solo sirve para permitir una reseña por comercio desde la misma conexión y no se muestra.</>,
            <><b>Preferencias</b> como el modo oscuro, guardadas solo en tu navegador.</>,
          ]}
        />
        <P><b>Si tenés un comercio con cuenta:</b></P>
        <Lista
          items={[
            'datos del comercio y de contacto (nombre, dirección, teléfono o WhatsApp comercial, email comercial, horarios, fotos, ofertas), que en su mayoría se publican en el mapa. El email y los datos de acceso de la cuenta no se publican;',
            'email y contraseña para entrar al panel (la contraseña se guarda cifrada por nuestro proveedor de autenticación; nadie de NOGOYORK puede verla);',
            'datos de la suscripción y de los pagos registrados, para administrar el servicio;',
            'las estadísticas de tu ficha.',
          ]}
        />
        <P>
          <b>Si pedís recuperar tu contraseña:</b> el email que ingreses, para que un administrador gestione el pedido. Para
          cambiarla te mandamos un enlace temporal encriptado, de único uso que vence a los 15 minutos.
        </P>
      </>
    ),
  },
  {
    id: 'terceros',
    titulo: 'Con quién se comparten',
    contenido: (
      <>
        <P>No vendemos ni cedemos tus datos. Para funcionar usamos estos proveedores, que los procesan por nuestra cuenta:</P>
        <Lista
          items={[
            'Supabase: base de datos y cuentas de user, con base de datos cifrada y agente automatizado 24 hs;',
            'el servicio de hosting del sitio (Vercel o Cloudflare con sus políticas de privacidad);',
            'OpenStreetMap: el mapa y la búsqueda de direcciones (recibe tu cifrado anónimo al cargar el mapa);',
            'Google Fonts: la tipografía);',
            'MET Norway: el clima (lo consulta nuestro servidor mediante una API automática, sin datos tuyos).',
          ]}
        />
        <P>
          Algunos de estos proveedores tienen servidores fuera de Argentina, por lo que los datos pueden alojarse en otros
          países. Lo hacemos con las garantías del art. 12 de la Ley 25.326: los proveedores se comprometen por contrato a
          proteger los datos con un nivel adecuado. Si tocás los canales de contacto de un comercio o "Cómo llegar", salís
          a plataformas externas (como WhatsApp, Instagram o Google Maps) y se aplican sus propias políticas.
        </P>
      </>
    ),
  },
  {
    id: 'comunicaciones',
    titulo: 'Mensajes que te podemos mandar',
    contenido: (
      <Lista
        items={[
          `A los comercios: avisos de vencimiento, pagos y cambios del servicio por correo electrónico o mensaje directo en Instagram (@${CONTACTO.instagramSoporte}). Son parte del servicio contratado.`,
          'Nunca te mandamos publicidad de terceros. Si algún día mandamos novedades de NOGOYORK, cada mensaje va a decir cómo dejar de recibirlas.',
        ]}
      />
    ),
  },
  {
    id: 'conservacion',
    titulo: 'Cuánto tiempo los guardamos',
    contenido: (
      <Lista
        items={[
          'Estadísticas: mientras el comercio esté en NOGOYORK (se usan en forma agregada).',
          'Reseñas y reportes: hasta que se borren por pedido tuyo, del comercio o por moderación.',
          'Datos de comercios y pagos: mientras la cuenta esté activa.',
          'Pedidos de recuperación de contraseña: hasta que se resuelven o vence el plazo de 15 minutos.',
        ]}
      />
    ),
  },
  {
    id: 'derechos',
    titulo: 'Tus derechos',
    contenido: (
      <>
        <P>
          Podés pedir <b>acceso</b> a tus datos, su <b>rectificación</b>, <b>actualización</b> o <b>supresión</b>, y retirar tu
          consentimiento, escribiendo a {contacto()} (o tocando el botón <b>MAIL</b> al pie de esta página). Respondemos los
          pedidos de acceso dentro de los 10 días corridos y los de rectificación o supresión dentro de los 5 días
          hábiles, como indica la ley (arts. 14 y 16 de la Ley 25.326). Para proteger tus datos podemos pedirte que
          acredites que sos el titular.
        </P>
      </>
    ),
  },
  {
    id: 'seguridad',
    titulo: 'Seguridad',
    contenido: (
      <P>
        Usamos conexiones cifradas (HTTPS), contraseñas cifradas y permisos para que cada comercio solo pueda ver y editar
        lo suyo. Ningún sistema es infalible: si detectamos un incidente que afecte tus datos, te lo vamos a informar.
      </P>
    ),
  },
  {
    id: 'menores',
    titulo: 'Menores de edad',
    contenido: (
      <P>
        Las cuentas de comercio son para mayores de 18 años. El mapa puede usarse sin cuenta; no pedimos ni guardamos
        datos para identificar a quien lo usa.
      </P>
    ),
  },
  {
    id: 'cambios',
    titulo: 'Cambios en esta política',
    contenido: <P>Si cambiamos esta política, actualizamos la fecha de arriba y, si el cambio es importante, lo avisamos en el sitio o te mandamos un mensaje privado para que estés informado en caso de ser comercio o miembro de NOGOYORK.</P>,
  },
];

export const PrivacidadPage: React.FC = () => (
  <LegalLayout
    titulo="Política de privacidad"
    intro={<P>Qué datos usa NOGOYORK, para qué, con quién se comparten y cómo podés pedir verlos, corregirlos o borrarlos.</P>}
    secciones={SECCIONES}
  />
);