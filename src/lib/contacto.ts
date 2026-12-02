// src/lib/contacto.ts

export const CONTACTO = {
  emailSoporte: 'juanagustinbarret@gmail.com',
  instagramSoporte: 'nogoyorkapp',
  instagramUrl: 'https://instagram.com/nogoyorkapp',
  whatsappSoporte: '',
  responsables: '',
  cuit: '',
  domicilio: '',
  horarioAtencion: 'de lunes a viernes de 9 a 20 h',
  ciudad: 'Nogoyá, Entre Ríos, Argentina',
  sitio: 'https://nogoyork.com',
};

export const ACTUALIZACION_LEGALES = '02/12/2026';

/** Cómo contactarnos en texto corrido sin exponer correo ni teléfono. */
export const textoContacto = () =>
  `nuestro correo de soporte o por Instagram en @${CONTACTO.instagramSoporte}`;

/** Formatea un número de WhatsApp si se pasa explícitamente. */
export function whatsappLegible(numero: string = CONTACTO.whatsappSoporte): string {
  if (!numero) return '';
  const m = /^549(\d{3})(\d{3})(\d{4})$/.exec(numero);
  return m ? `+54 9 ${m[1]} ${m[2]}-${m[3]}` : numero;
}

export const nombreResponsable = () => CONTACTO.responsables || 'los administradores de NOGOYORK';