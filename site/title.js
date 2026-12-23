// Draws the year (and song) that appear when the video goes back in time. Drawing it in the page
// means any alphabet works.
export const FONT = { silent: 'Limelight', technicolor: 'Shrikhand', sixties: 'Shrikhand', seventies: 'Shrikhand', vhs: 'VT323', camcorder: 'VT323', digicam: 'VT323', filtered: 'Archivo Black', clean: 'Archivo Black' };

export async function drawTitle(w, h, look, year, song = '', low = false) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d');
  const big = Math.min(w, h) * (FONT[look] === 'VT323' ? 0.26 : 0.19);
  const font = (size) => `${size}px "${FONT[look]}", sans-serif`;
  await document.fonts.load(font(big), String(year));
  g.textAlign = 'center';
  g.fillStyle = look === 'seventies' ? '#ffd27a' : '#fff8e7';
  g.shadowColor = 'rgba(0,0,0,.75)';
  g.shadowBlur = big * 0.14;
  g.shadowOffsetY = big * 0.03;
  const y = low ? h * 0.68 + big * 0.4 : h * 0.1 + big * 0.8; // high up, clear of the buttons that apps put over the lower part
  g.font = font(big);
  g.fillText(year, w / 2, y);
  if (song) {
    let size = big * 0.36;
    g.font = font(size);
    size *= Math.min(1, (w * 0.86) / g.measureText(song).width);
    g.font = font(size);
    g.fillText(song, w / 2, y + big * 0.55);
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}
