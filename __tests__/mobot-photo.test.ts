import {
  MOBOT_PHOTO_MAX_BYTES,
  MobotPhotoError,
  buildAskMultipart,
  decodeBase64,
  detectPhotoMimeType,
  preparePhoto,
} from '@/services/mobot-photo';

const JPEG_HEADER = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10];

function toBase64(bytes: number[] | Uint8Array): string {
  return Buffer.from(bytes).toString('base64');
}

function errorCodeOf(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (error) {
    return error instanceof MobotPhotoError ? error.code : 'unexpected';
  }
}

describe('decodeBase64', () => {
  it.each([0, 1, 2, 3, 4, 5, 255, 256, 1000])('décode %i octets', (length) => {
    const bytes = Array.from({ length }, (_, index) => (index * 37 + 11) % 256);

    expect(Array.from(decodeBase64(toBase64(bytes)))).toEqual(bytes);
  });

  it('ignore les retours à la ligne et le remplissage absent', () => {
    expect(Array.from(decodeBase64('/9j/\n4A=='))).toEqual([0xff, 0xd8, 0xff, 0xe0]);
    expect(Array.from(decodeBase64('/9j/4A'))).toEqual([0xff, 0xd8, 0xff, 0xe0]);
  });
});

describe('detectPhotoMimeType', () => {
  it('reconnaît les formats acceptés par le serveur', () => {
    expect(detectPhotoMimeType(new Uint8Array(JPEG_HEADER))).toBe('image/jpeg');
    expect(detectPhotoMimeType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(detectPhotoMimeType(new Uint8Array(Buffer.from('GIF89a')))).toBe('image/gif');
    expect(detectPhotoMimeType(new Uint8Array(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1')))).toBe('image/webp');
  });

  it('refuse le HEIC et les fichiers qui ne sont pas des images', () => {
    expect(detectPhotoMimeType(new Uint8Array(Buffer.from('\0\0\0\x18ftypheic', 'latin1')))).toBeNull();
    expect(detectPhotoMimeType(new Uint8Array(Buffer.from('%PDF-1.7')))).toBeNull();
    expect(detectPhotoMimeType(new Uint8Array([]))).toBeNull();
  });
});

describe('preparePhoto', () => {
  it('prépare une photo JPEG', () => {
    const photo = preparePhoto({ uri: 'file:///photo.jpg', base64: toBase64(JPEG_HEADER) });

    expect(photo.mimeType).toBe('image/jpeg');
    expect(photo.fileName).toBe('photo.jpg');
    expect(photo.uri).toBe('file:///photo.jpg');
    expect(Array.from(photo.bytes)).toEqual(JPEG_HEADER);
  });

  it('signale une photo illisible, non prise en charge ou trop lourde', () => {
    const tooLarge = new Uint8Array(MOBOT_PHOTO_MAX_BYTES + 1);
    tooLarge.set(JPEG_HEADER);

    expect(errorCodeOf(() => preparePhoto({ uri: 'x', base64: null }))).toBe('unreadable');
    expect(errorCodeOf(() => preparePhoto({ uri: 'x', base64: '' }))).toBe('unreadable');
    expect(errorCodeOf(() => preparePhoto({ uri: 'x', base64: toBase64([1, 2, 3, 4]) }))).toBe('not_image');
    expect(errorCodeOf(() => preparePhoto({ uri: 'x', base64: toBase64(tooLarge) }))).toBe('too_large');
  });

  it('accepte une photo de 5 Mo exactement', () => {
    const atLimit = new Uint8Array(MOBOT_PHOTO_MAX_BYTES);
    atLimit.set(JPEG_HEADER);

    expect(preparePhoto({ uri: 'x', base64: toBase64(atLimit) }).bytes.length).toBe(MOBOT_PHOTO_MAX_BYTES);
  });
});

describe('buildAskMultipart', () => {
  const photo = preparePhoto({ uri: 'x', base64: toBase64(JPEG_HEADER) });
  const conversationId = '5b0e8f8e-3c1b-4f3e-9d53-0c8f0f4f6a11';

  it('envoie la question, la conversation et la photo', () => {
    const body = Buffer.from(buildAskMultipart({ message: 'Qu’est-ce que c’est ?', conversationId, photo }, 'B'));

    expect(body.toString('utf8')).toContain(
      '--B\r\nContent-Disposition: form-data; name="message"\r\n\r\nQu’est-ce que c’est ?\r\n',
    );
    expect(body.toString('utf8')).toContain(
      `--B\r\nContent-Disposition: form-data; name="conversationId"\r\n\r\n${conversationId}\r\n`,
    );
    const fileHead = Buffer.from(
      '--B\r\nContent-Disposition: form-data; name="photo"; filename="photo.jpg"\r\nContent-Type: image/jpeg\r\n\r\n',
    );
    const fileStart = body.indexOf(fileHead) + fileHead.length;
    expect(Array.from(body.subarray(fileStart, fileStart + JPEG_HEADER.length))).toEqual(JPEG_HEADER);
    expect(body.subarray(fileStart + JPEG_HEADER.length).toString('latin1')).toBe('\r\n--B--\r\n');
  });

  it('n’envoie pas de champ message pour une photo seule', () => {
    const body = Buffer.from(buildAskMultipart({ message: '', conversationId, photo }, 'B'));

    expect(body.toString('latin1')).not.toContain('name="message"');
  });
});
