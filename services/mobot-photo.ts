/**
 * Photo jointe à une question Mobot. Le serveur n'accepte que JPEG, PNG, WebP
 * et GIF jusqu'à 5 Mo, et vérifie le format sur les premiers octets : on fait
 * la même vérification ici pour refuser la photo avant l'envoi.
 *
 * Fichier volontairement sans dépendance native : il est testé par Jest.
 */

export const MOBOT_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

export type MobotPhotoMimeType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export type MobotPhoto = {
  /** Fichier local, pour l'aperçu. */
  uri: string;
  bytes: Uint8Array;
  mimeType: MobotPhotoMimeType;
  fileName: string;
};

export type MobotPhotoErrorCode = 'not_image' | 'unreadable' | 'too_large';

export class MobotPhotoError extends Error {
  constructor(readonly code: MobotPhotoErrorCode) {
    super(code);
    this.name = 'MobotPhotoError';
  }
}

const EXTENSIONS: Record<MobotPhotoMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_VALUES = new Uint8Array(128);
for (let index = 0; index < BASE64_ALPHABET.length; index += 1) {
  BASE64_VALUES[BASE64_ALPHABET.charCodeAt(index)] = index;
}

export function decodeBase64(input: string): Uint8Array {
  const clean = input.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let offset = 0;

  for (let index = 0; index < clean.length; index += 4) {
    const a = BASE64_VALUES[clean.charCodeAt(index)];
    const b = BASE64_VALUES[clean.charCodeAt(index + 1)];
    const c = BASE64_VALUES[clean.charCodeAt(index + 2)];
    const d = BASE64_VALUES[clean.charCodeAt(index + 3)];
    // Les écritures au-delà de la longueur (fin sans remplissage) sont ignorées.
    bytes[offset] = (a << 2) | (b >> 4);
    bytes[offset + 1] = ((b & 15) << 4) | (c >> 2);
    bytes[offset + 2] = ((c & 3) << 6) | d;
    offset += 3;
  }
  return bytes;
}

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

export function detectPhotoMimeType(bytes: Uint8Array): MobotPhotoMimeType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // « GIF87a » ou « GIF89a »
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38]) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) {
    return 'image/gif';
  }
  // « RIFF….WEBP »
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return null;
}

/** Valide la photo choisie (format, poids) et la prépare pour l'envoi. */
export function preparePhoto(picked: { uri: string; base64: string | null }): MobotPhoto {
  if (!picked.base64) throw new MobotPhotoError('unreadable');
  // Inutile de décoder une photo déjà trop lourde.
  if ((picked.base64.length * 3) / 4 > MOBOT_PHOTO_MAX_BYTES + 3) throw new MobotPhotoError('too_large');

  const bytes = decodeBase64(picked.base64);
  if (bytes.length === 0) throw new MobotPhotoError('unreadable');
  if (bytes.length > MOBOT_PHOTO_MAX_BYTES) throw new MobotPhotoError('too_large');

  const mimeType = detectPhotoMimeType(bytes);
  if (!mimeType) throw new MobotPhotoError('not_image');
  return { uri: picked.uri, bytes, mimeType, fileName: `photo.${EXTENSIONS[mimeType]}` };
}

export function mobotPhotoErrorMessage(code: MobotPhotoErrorCode): string {
  if (code === 'too_large') return 'Cette photo est trop lourde (5 Mo maximum). Essayez avec une autre photo.';
  if (code === 'not_image') return 'Ce format d’image n’est pas pris en charge. Essayez avec une photo JPEG ou PNG.';
  return 'Impossible de lire cette image. Essayez avec une autre photo.';
}

/**
 * Corps `multipart/form-data` de la question. Construit à la main : le `fetch`
 * en flux d'Expo ne sait pas lire les fichiers `{ uri }` du FormData de React
 * Native.
 */
export function buildAskMultipart(
  input: { message: string; conversationId: string; photo: MobotPhoto },
  boundary: string,
): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const field = (name: string, value: string) =>
    `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`;

  const head = encoder.encode(
    (input.message ? field('message', input.message) : '') +
      field('conversationId', input.conversationId) +
      `--${boundary}\r\nContent-Disposition: form-data; name="photo"; filename="${input.photo.fileName}"\r\n` +
      `Content-Type: ${input.photo.mimeType}\r\n\r\n`,
  );
  const tail = encoder.encode(`\r\n--${boundary}--\r\n`);

  const body = new Uint8Array(head.length + input.photo.bytes.length + tail.length);
  body.set(head, 0);
  body.set(input.photo.bytes, head.length);
  body.set(tail, head.length + input.photo.bytes.length);
  return body;
}
