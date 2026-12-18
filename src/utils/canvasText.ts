/** Text and image helpers for the drawn documents (QR posters, certificate). The same file lives in cnt-it-apd-web and bapekkris-web. */

/** Largest font size (≤ max, ≥ min) at which `text` fits in `width`. Leaves ctx.font set to it. */
export function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, max: number, min: number, width: number, family: string): number {
  let size = max;
  for (;;) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (size <= min || ctx.measureText(text).width <= width) return size;
    size = Math.max(min, size - 2);
  }
}

/** Shortens `text` with an ellipsis until it fits in `width`. */
export function ellipsize(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Splits `text` into at most `maxLines` lines no wider than `width` (the last one gets an ellipsis). */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(next).width <= width) line = next;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines) kept[maxLines - 1] = `${kept[maxLines - 1]} …`;
  return kept.map((l) => ellipsize(ctx, l, width));
}

/** Breaks a code without spaces (an id) into lines no wider than `width`, after a hyphen when there is one. */
export function breakAnywhere(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let rest = text;
  while (rest) {
    let n = rest.length;
    while (n > 1 && ctx.measureText(rest.slice(0, n)).width > width) n--;
    const hyphen = n < rest.length ? rest.lastIndexOf('-', n - 1) : -1;
    if (hyphen > n / 2) n = hyphen + 1;
    lines.push(rest.slice(0, n));
    rest = rest.slice(n);
  }
  return lines;
}

/** Loads an image, or null when it cannot be fetched. `crossOrigin` keeps the canvas exportable for images from another host. */
export function loadImage(src: string, crossOrigin = false): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
