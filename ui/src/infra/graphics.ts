/** Fit a canvas backing store to its CSS size; return the actual integer device dimensions. */
export function fitCanvasToDisplay(canvas: HTMLCanvasElement, pixelRatio = window.devicePixelRatio || 1) {
  const width = Math.round(canvas.clientWidth * pixelRatio);
  const height = Math.round(canvas.clientHeight * pixelRatio);
  // Assigning either dimension clears the backing store and resets its drawing state.
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return { width, height, pixelRatio };
}

/** Center a drawing inside a viewport without changing its aspect ratio. */
export function containRect(width: number, height: number, sourceWidth: number, sourceHeight: number): [number, number, number, number] {
  if (sourceWidth <= 0 || sourceHeight <= 0) return [width / 2, height / 2, 0, 0];
  const scale = Math.min(width / sourceWidth, height / sourceHeight);
  const w = sourceWidth * scale;
  const h = sourceHeight * scale;
  return [(width - w) / 2, (height - h) / 2, w, h];
}
