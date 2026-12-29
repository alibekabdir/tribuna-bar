/** Размер фото из имени файла: «…-1600x1200.webp». У старых ссылок размера нет. */
export function photoSize(url: string | null | undefined) {
  const m = /-(\d+)x(\d+)\.webp$/.exec(url ?? "");
  return m ? { width: Number(m[1]), height: Number(m[2]) } : null;
}
/** Горизонтальное и квадратное фото ставится в верх баннера, вертикальное занимает его целиком. */
export const isWide = (url: string) => {
  const s = photoSize(url);
  return s ? s.width / s.height > 0.85 : true;
};
