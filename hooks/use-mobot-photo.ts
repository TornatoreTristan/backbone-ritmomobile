import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert } from 'react-native';

import { type MobotPhoto, MobotPhotoError, mobotPhotoErrorMessage, preparePhoto } from '@/services/mobot-photo';

export type MobotPhotoOrigin = 'camera' | 'gallery';

/**
 * Sans module de redimensionnement dans le build actuel, la seule compression
 * possible est la qualité JPEG appliquée par le sélecteur. Une photo qui
 * dépasse malgré tout 5 Mo est refusée avant l'envoi.
 */
const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.6,
  base64: true,
  exif: false,
};

async function canUseCamera(): Promise<boolean> {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();
  if (status === 'granted') return true;
  Alert.alert(
    'Permission refusée',
    'Autorisez l’accès à l’appareil photo dans les réglages pour envoyer une photo à Mobot.',
  );
  return false;
}

/** Photo jointe à la question en cours de rédaction. */
export function useMobotPhoto() {
  const [photo, setPhoto] = useState<MobotPhoto | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(origin: MobotPhotoOrigin) {
    setError(null);
    // La galerie passe par le sélecteur du système : aucune permission à demander.
    if (origin === 'camera' && !(await canUseCamera())) return;

    setIsPreparing(true);
    try {
      const result =
        origin === 'camera'
          ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
          : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);
      if (result.canceled) return;
      const asset = result.assets[0];
      setPhoto(preparePhoto({ uri: asset.uri, base64: asset.base64 ?? null }));
    } catch (failure) {
      setError(mobotPhotoErrorMessage(failure instanceof MobotPhotoError ? failure.code : 'unreadable'));
    } finally {
      setIsPreparing(false);
    }
  }

  return { photo, setPhoto, isPreparing, error, pick };
}
