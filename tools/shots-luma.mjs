// Rec. 709 luma of display-encoded RGB bytes, rounded to an 8-bit bin per pixel.
export function pngLuma(rgba) {
  const bins = new Uint32Array(256), n = rgba.length / 4;
  let sum = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const y = Math.round((2126 * rgba[i] + 7152 * rgba[i + 1] + 722 * rgba[i + 2]) / 10000);
    bins[y]++; sum += y;
  }
  const quantile = p => {
    let count = 0;
    for (let y = 0; y < bins.length; y++) if ((count += bins[y]) >= Math.ceil(n * p)) return y;
  };
  return { mean: +(sum / n).toFixed(3), p01: quantile(0.01), p99: quantile(0.99) };
}
