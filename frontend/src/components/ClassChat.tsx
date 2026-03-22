"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";

type Msg = {
  id: string;
  content: string | null;
  fileUrl: string | null;
  createdAt: string;
  classRole?: "teacher" | "student";
  user: { id: string; displayName: string; avatarUrl: string | null };
};

function classRoleLabel(role?: "teacher" | "student") {
  if (role === "teacher") return "Giáo Viên";
  return "Học Sinh";
}

function Avatar({
  name,
  url,
  small,
}: {
  name: string;
  url: string | null;
  small?: boolean;
}) {
  const size = small ? "h-8 w-8 text-xs" : "h-9 w-9 text-sm";
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        className={`${size} shrink-0 rounded-full object-cover`}
      />
    );
  }
  const initial = name.trim().slice(0, 1).toUpperCase() || "?";
  return (
    <span
      className={`${size} flex shrink-0 items-center justify-center rounded-full bg-zinc-300 font-medium text-zinc-800 dark:bg-zinc-600 dark:text-zinc-100`}
    >
      {initial}
    </span>
  );
}

export function ClassChat({ classId }: { classId: string }) {
  const token = useAuthStore((s) => s.accessToken);
  const userId = useAuthStore((s) => s.user?.id);
  const myName = useAuthStore((s) => s.user?.displayName ?? "Bạn");
  const [items, setItems] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const socketRef = useRef<Socket | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api<{ items: Msg[] }>(
          `/api/classes/${classId}/messages?limit=50`
        );
        if (!cancelled) setItems(res.items);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [classId]);

  useEffect(() => {
    if (!token) return;
    const base = process.env.NEXT_PUBLIC_WS_URL || "http://localhost:4000";
    const socket = io(base, {
      transports: ["websocket", "polling"],
      auth: { token },
    });
    socketRef.current = socket;
    socket.emit("class:join", classId);
    socket.on("message:new", (msg: Msg) => {
      setItems((prev) => [...prev, msg]);
    });
    return () => {
      socket.emit("class:leave", classId);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [classId, token]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [items]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await api(`/api/classes/${classId}/messages`, {
      method: "POST",
      body: JSON.stringify({ content: text.trim() }),
    });
    setText("");
  }

  return (
    <div className="flex h-[420px] flex-col rounded-2xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {loading && <p className="text-sm text-zinc-500">Đang tải tin nhắn…</p>}
        {items.map((m) => {
          const mine = m.user.id === userId;
          const label = mine ? `${myName} (Bạn)` : m.user.displayName;
          return (
            <div
              key={m.id}
              className={`flex gap-2 ${mine ? "flex-row-reverse" : "flex-row"}`}
            >
              <Avatar name={m.user.displayName} url={m.user.avatarUrl} small />
              <div
                className={`min-w-0 max-w-[78%] rounded-2xl px-3 py-2 text-sm ${
                  mine
                    ? "bg-emerald-600 text-white"
                    : "bg-white dark:bg-zinc-900"
                }`}
              >
                <p
                  className={`mb-0.5 text-xs font-medium ${
                    mine ? "text-emerald-100" : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {label}
                </p>
                <p
                  className={`mb-1 text-[10px] ${
                    mine ? "text-emerald-200/90" : "text-zinc-500 dark:text-zinc-500"
                  }`}
                >
                  {classRoleLabel(m.classRole)}
                </p>
                {m.content && <p className="whitespace-pre-wrap">{m.content}</p>}
                {m.fileUrl && (
                  <a
                    href={m.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`text-xs underline ${
                      mine ? "text-emerald-100" : "text-emerald-600"
                    }`}
                  >
                    File đính kèm
                  </a>
                )}
                <p
                  className={`mt-1 text-[10px] ${
                    mine ? "text-emerald-200" : "opacity-60"
                  }`}
                >
                  {new Date(m.createdAt).toLocaleString("vi-VN")}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      <form
        onSubmit={send}
        className="flex gap-2 border-t border-zinc-200 p-2 dark:border-zinc-800"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nhập tin nhắn…"
          className="flex-1 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-900"
        />
        <button
          type="submit"
          className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white"
        >
          Gửi
        </button>
      </form>
    </div>
  );
}
