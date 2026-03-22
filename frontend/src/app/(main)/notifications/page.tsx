"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Row = {
  id: string;
  content: string;
  type: string;
  isRead: boolean;
  createdAt: string;
};

export default function NotificationsPage() {
  const [data, setData] = useState<{
    items: Row[];
    unreadCount: number;
  } | null>(null);

  async function load() {
    const res = await api<{
      items: Row[];
      unreadCount: number;
    }>("/api/notifications");
    setData(res);
  }

  useEffect(() => {
    load().catch(() => null);
  }, []);

  async function markRead(id: string) {
    await api(`/api/notifications/${id}/read`, { method: "PATCH" });
    await load();
  }

  async function markAll() {
    await api("/api/notifications/read-all", { method: "POST" });
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Thông báo</h1>
          <p className="text-sm text-zinc-500">
            {data && `${data.unreadCount} chưa đọc`}
          </p>
        </div>
        <button
          type="button"
          onClick={markAll}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-600"
        >
          Đánh dấu đã đọc tất cả
        </button>
      </div>
      <ul className="space-y-2">
        {data?.items.map((n) => (
          <li
            key={n.id}
            className={`flex items-start justify-between gap-4 rounded-xl border p-4 ${
              n.isRead
                ? "border-zinc-200 dark:border-zinc-800"
                : "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20"
            }`}
          >
            <div>
              <p className="text-sm">{n.content}</p>
              <p className="mt-1 text-xs text-zinc-500">
                {new Date(n.createdAt).toLocaleString("vi-VN")} · {n.type}
              </p>
            </div>
            {!n.isRead && (
              <button
                type="button"
                onClick={() => markRead(n.id)}
                className="shrink-0 text-xs text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Đã đọc
              </button>
            )}
          </li>
        ))}
        {data?.items.length === 0 && (
          <p className="text-zinc-500">Không có thông báo.</p>
        )}
      </ul>
    </div>
  );
}
