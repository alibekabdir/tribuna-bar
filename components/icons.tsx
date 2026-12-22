const P: Record<string, React.ReactNode> = {
  home: <><path d="M4 11 12 4l8 7v9H4z" /><path d="M10 20v-6h4v6" /></>,
  afisha: <><path d="M4 5h16v14H4z" /><path d="M8 3v4M16 3v4M4 10h16" /></>,
  menu: <path d="M6 3v8a2 2 0 0 0 4 0V3M8 11v10M17 3c-2 2-2 6 0 8v10" />,
  my: <><path d="M4 8a2 2 0 0 1 0 4v5h16v-5a2 2 0 0 1 0-4V5H4z" /><path d="M14 5v12" /></>,
  pin: <><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  chat: <path d="M12 3a9 9 0 0 0-7.8 13.500L3 21l4.700-1.200A9 9 0 1 0 12 3zM8.500 10h7M8.500 14h4.500" />,
  ok: <><circle cx="12" cy="12" r="9" /><path d="m8 12.500 3 3 5-6" /></>,
};
export function Icon({ name }: { name: keyof typeof P & string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {P[name]}
    </svg>
  );
}
export const Star = () => (
  <svg className="mk" viewBox="0 0 24 24" role="img" aria-label="Рекомендуем">
    <path d="m12 2.500 2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.400 6.100 20.500l1.200-6.500L2.500 9.400l6.600-.9z" fill="#E9A83A" />
  </svg>
);
export const Chili = () => (
  <svg className="mk" viewBox="0 0 24 24" role="img" aria-label="Остро">
    <path d="M14.500 6.500c3.200 1 5 4 4 8-1 4.200-5.500 7-12.500 6.500 4.500-1.800 6.500-5 6.500-9 0-2.200.5-4 2-5.500z" fill="#F0503F" />
    <path d="M14.500 6.500c0-2 1-3.200 3-3.500" stroke="#5FBF6F" strokeWidth="2.200" fill="none" strokeLinecap="round" />
  </svg>
);
