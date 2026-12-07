/**
 * Works out why the browser didn't turn the camera on, as a message for the
 * user. expo-camera reports every failure as "permission denied", even when the
 * user allowed the camera and something else went wrong (another app using it,
 * no camera, an http:// page). Without a message the scanner looked stuck.
 */
export async function findCameraProblem(): Promise<string> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    return "Browsers only allow the camera on secure pages (https:// or localhost), so it's blocked here. You can still choose a photo.";
  }

  const state = await permissionState();
  if (state === 'denied') {
    return "Camera access is blocked for this site. Allow it in your browser's site settings, then try again.";
  }
  if (state === 'prompt') {
    return 'The browser needs your permission to use the camera. Tap "Allow camera" and choose Allow when it asks.';
  }

  // Permission was granted (or the browser can't say), so something else
  // stopped the camera. Try once more to find out what.
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((track) => track.stop());
    return "The camera didn't start. Try again.";
  } catch (error) {
    return describeCameraError(error);
  }
}

/** A message for an error the browser gave when starting the camera. */
export function describeCameraError(error: unknown): string {
  const { name = '', message = '' } = (error ?? {}) as { name?: string; message?: string };
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') {
    // The browser uses its default camera. A virtual camera (OBS Virtual
    // Camera when OBS is closed) or one another app is using fails like this.
    return "Your browser couldn't start the camera. Close any other app using it (a video call, for example). If you have more than one camera, like OBS Virtual Camera, choose your webcam in the browser's camera settings for this site, then try again.";
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found. You can choose a photo instead.';
  }
  if (name === 'NotAllowedError') {
    return 'Camera access is blocked by your browser or computer settings. Allow it, then try again.';
  }
  return `Couldn't turn on the camera${message ? ` (${message})` : ''}. You can choose a photo instead.`;
}

async function permissionState(): Promise<PermissionState | 'unknown'> {
  try {
    return (await navigator.permissions.query({ name: 'camera' as PermissionName })).state;
  } catch {
    return 'unknown'; // older Firefox can't query the camera permission
  }
}
