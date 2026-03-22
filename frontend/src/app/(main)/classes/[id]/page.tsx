"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { ClassChat } from "@/components/ClassChat";
import { CreateAssignmentModal } from "@/components/CreateAssignmentModal";

type ClassDetail = {
  id: string;
  name: string;
  joinCode: string;
  ownerId: string;
  myRole: "teacher" | "student";
  owner: { displayName: string };
};

type AssignmentRow = {
  id: string;
  title: string;
  deadline: string;
  status?: string;
  mySubmission: { grade: unknown } | null;
  submittedCount?: number;
  totalStudents?: number;
};

type AttendanceSessionRow = {
  id: string;
  sessionDate: string;
  _count: { records: number };
};

type AttendeeRecord = {
  id: string;
  markedAt: string;
  user: {
    id: string;
    displayName: string;
    email: string;
    avatarUrl: string | null;
  };
};

function statusLabel(s?: string) {
  if (s === "not_submitted") return "Chưa nộp";
  if (s === "submitted") return "Đã nộp";
  if (s === "late") return "Quá hạn";
  return s ?? "";
}

function memberRoleVi(role: string) {
  return role === "teacher" ? "Giáo Viên" : "Học Sinh";
}

export default function ClassDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const token = useAuthStore((s) => s.accessToken);
  const myUserId = useAuthStore((s) => s.user?.id);
  const [tab, setTab] = useState<"stream" | "work" | "people" | "att">(
    "stream"
  );
  const [cls, setCls] = useState<ClassDetail | null>(null);
  const [assignments, setAssignments] = useState<{
    items: AssignmentRow[];
  } | null>(null);
  const [members, setMembers] = useState<
    {
      id: string;
      user: { id: string; displayName: string; email: string };
      role: string;
    }[]
  >([]);
  const [stats, setStats] = useState<{
    participationPercent: number;
    totalSessions: number;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [createModalOpen, setCreateModalOpen] = useState(false);

  const [attSessions, setAttSessions] = useState<AttendanceSessionRow[]>([]);
  const [activeAttSessionId, setActiveAttSessionId] = useState<string | null>(
    null
  );
  const [attendees, setAttendees] = useState<AttendeeRecord[]>([]);
  const [attLoading, setAttLoading] = useState(false);

  const refresh = useCallback(async () => {
    const c = await api<ClassDetail>(`/api/classes/${id}`);
    setCls(c);
    const as = await api<{ items: AssignmentRow[] }>(
      `/api/classes/${id}/assignments`
    );
    setAssignments(as);
    const mem = await api<
      {
        id: string;
        user: { id: string; displayName: string; email: string };
        role: string;
      }[]
    >(`/api/classes/${id}/members`);
    setMembers(mem);
    const st = await api<{
      participationPercent: number;
      totalSessions: number;
    }>(`/api/classes/${id}/attendance/stats`);
    setStats(st);
  }, [id]);

  useEffect(() => {
    refresh().catch((e) => setErr(e instanceof Error ? e.message : "Lỗi"));
  }, [id, refresh]);

  const loadAttendanceList = useCallback(async () => {
    try {
      const sessions = await api<AttendanceSessionRow[]>(
        `/api/classes/${id}/attendance/sessions`
      );
      setAttSessions(sessions);
      setActiveAttSessionId((prev) => {
        if (prev && sessions.some((s) => s.id === prev)) return prev;
        return sessions[0]?.id ?? null;
      });
    } catch {
      setAttSessions([]);
      setActiveAttSessionId(null);
    }
  }, [id]);

  useEffect(() => {
    if (tab !== "att") return;
    loadAttendanceList().catch(() => null);
  }, [tab, id, loadAttendanceList]);

  useEffect(() => {
    if (tab !== "att" || !token) return;
    const base = process.env.NEXT_PUBLIC_WS_URL || "http://localhost:4000";
    const socket = io(base, {
      transports: ["websocket", "polling"],
      auth: { token },
    });
    socket.emit("class:join", id);
    socket.on(
      "attendance:update",
      (p: { classId?: string; sessionId?: string }) => {
        if (p.classId !== id) return;
        void loadAttendanceList();
      }
    );
    return () => {
      socket.emit("class:leave", id);
      socket.disconnect();
    };
  }, [tab, id, token, loadAttendanceList]);

  useEffect(() => {
    if (tab !== "att" || !activeAttSessionId) {
      if (tab === "att" && !activeAttSessionId) setAttendees([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setAttLoading(true);
      try {
        const detail = await api<{ records: AttendeeRecord[] }>(
          `/api/attendance/sessions/${activeAttSessionId}`
        );
        if (!cancelled) setAttendees(detail.records);
      } catch {
        if (!cancelled) setAttendees([]);
      } finally {
        if (!cancelled) setAttLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tab, activeAttSessionId]);

  async function createAttendanceSession() {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    await api(`/api/classes/${id}/attendance/sessions`, {
      method: "POST",
      body: JSON.stringify({ sessionDate: today.toISOString() }),
    });
    await refresh();
    await loadAttendanceList();
  }

  async function markPresent() {
    const sessions = await api<{ id: string }[]>(
      `/api/classes/${id}/attendance/sessions`
    );
    const latest = sessions[0];
    if (!latest) {
      setErr("Chưa có phiên điểm danh. Nhờ giáo viên tạo phiên.");
      return;
    }
    await api(`/api/attendance/sessions/${latest.id}/present`, {
      method: "POST",
    });
    await refresh();
    setActiveAttSessionId(latest.id);
    await loadAttendanceList();
  }

  async function deleteClass() {
    if (!confirm("Xóa lớp vĩnh viễn?")) return;
    await api(`/api/classes/${id}`, { method: "DELETE" });
    window.location.href = "/classes";
  }

  async function promoteToTeacher(targetUserId: string) {
    if (!confirm("Thăng thành viên này lên giáo viên trong lớp?")) return;
    try {
      await api(`/api/classes/${id}/members/${targetUserId}`, {
        method: "PATCH",
        body: JSON.stringify({ role: "teacher" }),
      });
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Thăng quyền thất bại");
    }
  }

  if (!cls) {
    return (
      <p className="text-zinc-500">{err ?? "Đang tải…"}</p>
    );
  }

  return (
    <div className="space-y-6">
      {cls.myRole === "teacher" && (
        <CreateAssignmentModal
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          classId={id}
          onCreated={() => void refresh()}
        />
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/classes" className="text-sm text-emerald-600 hover:underline">
            ← Lớp học
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">{cls.name}</h1>
          <p className="text-sm text-zinc-500">
            Mã lớp: <strong>{cls.joinCode}</strong> · Giáo viên: {cls.owner.displayName}{" "}
            · Bạn: {cls.myRole}
          </p>
        </div>
        {cls.myRole === "teacher" && (
          <button
            type="button"
            onClick={deleteClass}
            className="rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-700 dark:border-red-900 dark:text-red-300"
          >
            Xóa lớp
          </button>
        )}
      </div>

      {err && (
        <p className="text-sm text-red-600">{err}</p>
      )}

      <div className="flex flex-wrap gap-2 border-b border-zinc-200 pb-2 dark:border-zinc-800">
        {(
          [
            ["stream", "Bảng tin / Chat"],
            ["work", "Bài tập"],
            ["att", "Điểm danh"],
            ["people", "Thành viên"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === k
                ? "bg-emerald-600 text-white"
                : "bg-zinc-100 dark:bg-zinc-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "stream" && (
        <div>
          <h2 className="mb-2 font-medium">Chat lớp (realtime)</h2>
          <ClassChat classId={id} />
        </div>
      )}

      {tab === "work" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Bài tập</h2>
            {cls.myRole === "teacher" && (
              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700"
              >
                + Giao bài mới
              </button>
            )}
          </div>
          <ul className="space-y-2">
            {assignments?.items.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/classes/${id}/assignments/${a.id}`}
                  className="block rounded-xl border border-zinc-200 bg-white p-3 transition hover:border-emerald-400 dark:border-zinc-800 dark:hover:border-emerald-600"
                >
                  <p className="font-medium">{a.title}</p>
                  <p className="text-xs text-zinc-500">
                    Hạn: {new Date(a.deadline).toLocaleString("vi-VN")}
                    {a.status && ` · ${statusLabel(a.status)}`}
                    {cls.myRole === "teacher" &&
                      a.totalStudents !== undefined &&
                      a.submittedCount !== undefined && (
                        <span className="ml-2 font-medium text-zinc-700 dark:text-zinc-300">
                          · Đã nộp: {a.submittedCount}/{a.totalStudents}
                        </span>
                      )}
                  </p>
                  {a.mySubmission?.grade != null && (
                    <p className="text-sm text-emerald-600">
                      Điểm: {String(a.mySubmission.grade)}
                    </p>
                  )}
                  <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    Xem chi tiết & nộp bài →
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "att" && (
        <div className="space-y-6">
          {stats && (
            <p className="text-sm">
              Tham gia điểm danh (ước lượng):{" "}
              <strong>{stats.participationPercent}%</strong> —{" "}
              {stats.totalSessions} buổi đã tạo
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {cls.myRole === "teacher" && (
              <button
                type="button"
                onClick={createAttendanceSession}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm text-white"
              >
                Tạo phiên điểm danh hôm nay
              </button>
            )}
            {cls.myRole === "student" && (
              <button
                type="button"
                onClick={markPresent}
                className="rounded-lg border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-600"
              >
                Có mặt
              </button>
            )}
            {attSessions.length > 0 && (
              <label className="flex items-center gap-2 text-sm">
                <span className="text-zinc-500">Phiên:</span>
                <select
                  value={activeAttSessionId ?? ""}
                  onChange={(e) => setActiveAttSessionId(e.target.value || null)}
                  className="rounded-lg border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-600 dark:bg-zinc-900"
                >
                  {attSessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {new Date(s.sessionDate).toLocaleDateString("vi-VN")} (
                      {s._count.records} người)
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <h3 className="font-medium">
              Đã điểm danh
              {attLoading && (
                <span className="ml-2 text-xs font-normal text-zinc-500">
                  (đang cập nhật…)
                </span>
              )}
            </h3>
            {!activeAttSessionId && (
              <p className="mt-2 text-sm text-zinc-500">
                Chưa có phiên điểm danh. Giáo viên hãy tạo phiên trước.
              </p>
            )}
            {activeAttSessionId && attendees.length === 0 && !attLoading && (
              <p className="mt-2 text-sm text-zinc-500">
                Chưa có học sinh nào điểm danh trong phiên này.
              </p>
            )}
            <ul className="mt-3 space-y-2">
              {attendees.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-3 rounded-xl border border-zinc-100 px-3 py-2 dark:border-zinc-800"
                >
                  {r.user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={r.user.avatarUrl}
                      alt=""
                      className="h-9 w-9 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-200 text-sm font-medium dark:bg-zinc-700">
                      {r.user.displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.user.displayName}</p>
                    <p className="text-xs text-zinc-500">
                      {new Date(r.markedAt).toLocaleString("vi-VN")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === "people" && (
        <ul className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {members.map((m) => {
            const isOwner = m.user.id === cls.ownerId;
            const canPromote =
              myUserId === cls.ownerId &&
              m.role === "student" &&
              !isOwner;
            return (
              <li
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div>
                  <span className="font-medium">{m.user.displayName}</span>
                  {isOwner && (
                    <span className="ml-2 text-xs text-amber-600 dark:text-amber-400">
                      (Chủ lớp)
                    </span>
                  )}
                  <p className="text-sm text-zinc-500">
                    {memberRoleVi(m.role)}
                  </p>
                </div>
                {canPromote && (
                  <button
                    type="button"
                    onClick={() => promoteToTeacher(m.user.id)}
                    className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    Thăng làm giáo viên
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
