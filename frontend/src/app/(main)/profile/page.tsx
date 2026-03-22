"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";

export default function ProfilePage() {
  const setUser = useAuthStore((s) => s.setUser);
  const user = useAuthStore((s) => s.user);
  const [displayName, setDisplayName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.displayName) setDisplayName(user.displayName);
  }, [user]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const u = await api<{
      id: string;
      email: string;
      displayName: string;
      role: "teacher" | "student";
      avatarUrl: string | null;
    }>("/api/users/me", {
      method: "PATCH",
      body: JSON.stringify({ displayName }),
    });
    setUser(u);
    setMsg("Đã lưu.");
  }

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="text-2xl font-semibold">Hồ sơ</h1>
      <form
        onSubmit={save}
        className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div>
          <label className="text-sm font-medium">Email</label>
          <p className="text-zinc-600 dark:text-zinc-400">{user?.email}</p>
        </div>
        <div className="mt-4">
          <label className="text-sm font-medium">Tên hiển thị</label>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950"
          />
        </div>
        <p className="mt-4 text-xs text-zinc-500">
          Avatar: cấu hình Cloudinary trên backend (`POST /api/users/me/avatar`) để upload ảnh.
        </p>
        {msg && <p className="mt-3 text-sm text-emerald-600">{msg}</p>}
        <button
          type="submit"
          className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white"
        >
          Lưu
        </button>
      </form>
    </div>
  );
}
