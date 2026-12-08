/**
 * Message for when the user didn't allow the camera. On phones the only way
 * the permission request fails is the user saying no; the browser version
 * (cameraProblem.web.ts) has more cases.
 */
export async function findCameraProblem(): Promise<string> {
  return 'Chip Origins needs permission to use the camera. Tap "Allow camera" to ask again, or choose a photo instead.';
}

/** A message for an error from starting the camera. */
export function describeCameraError(error: unknown): string {
  const { message = '' } = (error ?? {}) as { message?: string };
  return `Couldn't start the camera${message ? ` (${message})` : ''}. You can choose a photo instead.`;
}
