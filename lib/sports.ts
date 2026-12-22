/** Виды событий и цвета плашек — таблица из раздела 4 ТЗ. */
export const SPORT_STYLE: Record<string, { label: string; bg: string; ink: string; from: string; to: string }> = {
  football: { label: "Футбол", bg: "#24773F", ink: "#FFFFFF", from: "#1C6B3C", to: "#0C2917" },
  mma: { label: "Единоборства", bg: "#F08A24", ink: "#241200", from: "#8A4310", to: "#2B1204" },
  f1: { label: "Формула-1", bg: "#D8342B", ink: "#FFFFFF", from: "#7E1B16", to: "#2A0806" },
  esports: { label: "Киберспорт", bg: "#7A4BD1", ink: "#FFFFFF", from: "#4B2A8C", to: "#170B2E" },
  hockey: { label: "Хоккей", bg: "#2F6FD6", ink: "#FFFFFF", from: "#1F4A92", to: "#081733" },
  tennis: { label: "Теннис", bg: "#C6DB78", ink: "#1B2607", from: "#6C7F2B", to: "#20270A" },
  playstation: { label: "PlayStation турниры", bg: "#F2C230", ink: "#261C00", from: "#7A5D0C", to: "#271D02" },
  bar: { label: "Мероприятия бара", bg: "#F2C230", ink: "#261C00", from: "#7A5D0C", to: "#271D02" },
  basketball: { label: "Баскетбол", bg: "#A5633A", ink: "#FFFFFF", from: "#6B3D22", to: "#22120A" },
  other: { label: "Другое", bg: "#66756B", ink: "#FFFFFF", from: "#3C4A41", to: "#141A16" },
};
export const SPORTS: Record<string, string> = Object.fromEntries(Object.entries(SPORT_STYLE).map(([k, v]) => [k, v.label]));
export const sportStyle = (s: string) => SPORT_STYLE[s] ?? SPORT_STYLE.other;
