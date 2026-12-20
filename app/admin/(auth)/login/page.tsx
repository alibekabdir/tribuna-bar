"use client";
import { useState } from "react";

export default function LoginPage() {
  const [f, setF] = useState({ login: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    setBusy(false);
    if (r.ok) window.location.href = "/admin";
    else setErr((await r.json().catch(() => ({}))).message ?? "Ошибка входа");
  };
  return (
    <div className="container" style={{ maxWidth: 420, paddingTop: 80 }}>
      <form className="card stack" onSubmit={submit}>
        <h1 style={{ fontFamily: "var(--font-display)", textTransform: "uppercase", margin: 0 }}>Tribuna Bar · панель</h1>
        <div className="field">
          <label htmlFor="l">Логин</label>
          <input id="l" autoComplete="username" value={f.login} onChange={(e) => setF({ ...f, login: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="p">Пароль</label>
          <input id="p" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </div>
        {err && <div className="notice notice-bad small">{err}</div>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Входим…" : "Войти"}
        </button>
      </form>
    </div>
  );
}
