"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";

type ClassRow = {
  id: string;
  name: string;
  joinCode: string;
  myRole: "teacher" | "student";
  memberCount?: number;
  assignmentCount?: number;
};

export default function ClassesPage() {
  const user = useAuthStore((s) => s.user);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    const data = await api<ClassRow[]>("/api/classes");
    setClasses(data);
  }

  useEffect(() => {
    load().catch((e) => setErr(e instanceof Error ? e.message : "Lỗi"));
  }, []);

  async function createClass(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await api("/api/classes", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setName("");
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Lỗi");
    }
  }

  async function joinClass(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await api("/api/classes/join", {
        method: "POST",
        body: JSON.stringify({ joinCode }),
      });
      setJoinCode("");
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Lỗi");
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Lớp học</h1>
        <p className="text-zinc-500">Tạo lớp hoặc tham gia bằng mã</p>
      </div>

      {err && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {err}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {user?.role === "teacher" && (
          <form
            onSubmit={createClass}
            className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 className="font-medium">Tạo lớp</h2>
            <input
              placeholder="Tên lớp"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="mt-2 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950"
            />
            <button
              type="submit"
              className="mt-3 w-full rounded-lg bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Tạo
            </button>
          </form>
        )}
        <form
          onSubmit={joinClass}
          className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <h2 className="font-medium">Tham gia lớp</h2>
          <input
            placeholder="Mã lớp"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            required
            className="mt-2 w-full rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-600 dark:bg-zinc-950"
          />
          <button
            type="submit"
            className="mt-3 w-full rounded-lg border border-zinc-300 py-2 text-sm font-medium dark:border-zinc-600"
          >
            Tham gia
          </button>
        </form>
      </div>

      <ul className="space-y-3">
        {classes.map((c) => (
          <li key={c.id}>
            <Link
              href={`/classes/${c.id}`}
              className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white p-4 transition hover:border-emerald-300 dark:border-zinc-800 dark:hover:border-emerald-700"
            >
              <div>
                <p className="font-medium">{c.name}</p>
                <p className="text-xs text-zinc-500">
                  Mã: {c.joinCode} · Vai trò: {c.myRole}
                </p>
              </div>
              <span className="text-emerald-600 dark:text-emerald-400">→</span>
            </Link>
          </li>
        ))}
        {classes.length === 0 && (
          <p className="text-zinc-500">Chưa có lớp nào.</p>
        )}
      </ul>
    </div>
  );
}
