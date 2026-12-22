/** Asks each picture server for a 16:9 copy about `width` pixels wide; the originals can be 4K. */
export function artworkUrl(image: string, width: number): string {
  const url = new URL(image);
  const height = Math.round((width * 9) / 16);
  if (url.hostname === "images.metadata.sky.com") {
    url.pathname += `/${width}`;
  } else if (url.hostname === "shahid.mbc.net") {
    url.search = `?width=${width}&height=${height}`;
  } else {
    url.search = `?w=${width}&h=${height}`;
  }
  return url.toString();
}
