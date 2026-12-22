"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { checkContact, ContactFields, post } from "./GuestForm";

export function LoginForm() {
  const router = useRouter();
  const [c, setC] = useState({ name: "", phone: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bad = checkContact(c);
    if (bad) return setErr(bad);
    setBusy(true);
    const r = await post("/api/session", { name: c.name, phone: `+7${c.phone}` });
    setBusy(false);
    if (r.ok) router.refresh();
    else setErr(r.message);
  };
  return (
    <form className="card" style={{ gap: 12 }} onSubmit={submit} noValidate>
      <p className="small muted">Введи имя и номер телефона, которые указал при брони.</p>
      <ContactFields id="lg" value={c} onChange={setC} />
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn" disabled={busy}>Показать брони</button>
    </form>
  );
}
