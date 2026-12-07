/**
 * Work out which part of a captured photo was inside the on-screen guide box.
 *
 * The camera preview fills the screen the way CSS `object-fit: cover` does:
 * the camera frame is scaled up until it covers the view and the overflow is
 * cut off. In a phone-shaped window a landscape webcam frame loses most of its
 * width, so the photo contains a lot more than the user saw. Reading only the
 * area under the guide box makes text recognition faster and more accurate.
 *
 * Kept free of React Native imports so it can be tested with plain Node.
 */

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

/** A rectangle in fractions (0-1) of the photo's width and height. */
export type FocusArea = Rect;

/**
 * Maps `box` (in view coordinates) onto a photo shown with cover scaling in
 * `view`, grows it by `margin` (a fraction of the box size on each side) to
 * allow for imperfect aiming, and clamps it to the photo.
 */
export function guideBoxToPhoto(view: Size, box: Rect, photo: Size, margin = 0.3): FocusArea {
  const scale = Math.max(view.width / photo.width, view.height / photo.height);
  const offsetX = (photo.width * scale - view.width) / 2;
  const offsetY = (photo.height * scale - view.height) / 2;

  const x = (box.x - box.width * margin + offsetX) / scale;
  const y = (box.y - box.height * margin + offsetY) / scale;
  const right = (box.x + box.width * (1 + margin) + offsetX) / scale;
  const bottom = (box.y + box.height * (1 + margin) + offsetY) / scale;

  const left = clamp(x / photo.width);
  const top = clamp(y / photo.height);
  return {
    x: left,
    y: top,
    width: clamp(right / photo.width) - left,
    height: clamp(bottom / photo.height) - top,
  };
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
