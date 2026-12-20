"use client";
import { useEffect } from "react";

export function TrackView({ eventId }: { eventId: number }) {
  useEffect(() => {
    const key = `tb_view_${eventId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventId, type: "view" }),
      keepalive: true,
    }).catch(() => {});
  }, [eventId]);
  return null;
}
