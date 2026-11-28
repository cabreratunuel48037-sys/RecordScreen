import { useCallback, useEffect, useState } from 'react';
import { MediaDeviceLists } from '../types/studio';

export function useMediaDevices() {
  const [devices, setDevices] = useState<MediaDeviceLists>({
    cameras: [],
    microphones: [],
  });
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const cameras = list.filter((d) => d.kind === 'videoinput');
      const microphones = list.filter((d) => d.kind === 'audioinput');
      setDevices({ cameras, microphones });
    } catch (err) {
      console.warn('Error enumerating devices:', err);
    }
  }, []);

  const requestPermissions = useCallback(
    async (opts: { video?: boolean; audio?: boolean } = { video: true, audio: true }) => {
      setPermissionError(null);
      try {
        const tempStream = await navigator.mediaDevices.getUserMedia({
          video: opts.video ?? false,
          audio: opts.audio ?? false,
        });
        tempStream.getTracks().forEach((t) => t.stop());
        await refreshDevices();
        return true;
      } catch (err) {
        const msg =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Permiso denegado. Habilita el acceso a cámara o micrófono en tu navegador.'
            : 'No se pudo acceder a los dispositivos de entrada.';
        setPermissionError(msg);
        return false;
      }
    },
    [refreshDevices]
  );

  useEffect(() => {
    refreshDevices();
    if (!navigator.mediaDevices) return;
    const handler = () => refreshDevices();
    navigator.mediaDevices.addEventListener('devicechange', handler);
    return () => {
      navigator.mediaDevices.removeEventListener('devicechange', handler);
    };
  }, [refreshDevices]);

  return {
    cameras: devices.cameras,
    microphones: devices.microphones,
    permissionError,
    refreshDevices,
    requestPermissions,
  };
}
