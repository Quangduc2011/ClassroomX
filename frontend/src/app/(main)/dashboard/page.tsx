"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";

type Summary = {
  classCount: number;
  assignmentStats: {
    total: number;
    submitted: number;
    submissionRate: number;
  };
  attendanceStats: {
    totalSessions: number;
    presentSessions: number;
    attendanceRate: number;
  };
  unreadNotifications: number;
};

type Deadlines = {
  items: {
    id: string;
    title: string;
    deadline: string;
    className: string;
    submitted: boolean;
  }[];
};

function startOfWeekMonday(d: Date) {
  const x = new Date(d);
  const day = x.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  x.setDate(x.getDate() + diff);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  x.setHours(0, 0, 0, 0);
  return x;
}

function sameCalendarDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

const WEEK_LABELS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function DeadlineWeekCalendar({ items }: { items: Deadlines["items"] }) {
  const start = startOfWeekMonday(new Date());
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  return (
    <div>
      <h2 className="mb-3 font-medium">Lịch tuần — deadline</h2>
      <p className="mb-4 text-xs text-zinc-500">
        Tuần bắt đầu thứ Hai. Các bài có hạn trong 21 ngày tới.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {days.map((day, i) => {
          const isToday = sameCalendarDay(day, today);
          const dayItems = items.filter((it) =>
            sameCalendarDay(new Date(it.deadline), day)
          );
          return (
            <div
              key={i}
              className={`flex min-h-[130px] flex-col rounded-xl border p-2 text-left ${
                isToday
                  ? "border-emerald-500 bg-emerald-50/80 dark:border-emerald-600 dark:bg-emerald-950/30"
                  : "border-zinc-200 dark:border-zinc-800"
              }`}
            >
              <div className="text-center text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                {WEEK_LABELS[i]}
              </div>
              <div className="text-center text-lg font-semibold tabular-nums">
                {day.getDate()}
              </div>
              <ul className="mt-2 flex-1 space-y-1 overflow-hidden">
                {dayItems.map((it) => (
                  <li
                    key={it.id}
                    className="truncate rounded bg-emerald-600/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100"
                    title={`${it.title} — ${it.className}`}
                  >
                    {it.title}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Màu theo tỷ lệ % — chỉ áp dụng khi có dữ liệu (total &gt; 0 hoặc có phiên điểm danh) */
function ratePercentClass(
  rate: number,
  hasData: boolean
): string {
  if (!hasData) return "text-zinc-400 dark:text-zinc-500";
  if (rate >= 80) return "text-emerald-600 dark:text-emerald-400";
  if (rate >= 50) return "text-zinc-900 dark:text-zinc-100";
  if (rate >= 30) return "text-amber-600 dark:text-amber-400";
  return "text-red-600 dark:text-red-400";
}

export default function DashboardPage() {
  const role = useAuthStore((s) => s.user?.role);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [deadlines, setDeadlines] = useState<Deadlines | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [s, d] = await Promise.all([
          api<Summary>("/api/dashboard/summary"),
          api<Deadlines>("/api/dashboard/deadlines?days=21"),
        ]);
        if (!cancelled) {
          setSummary(s);
          setDeadlines(d);
        }
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : "Lỗi tải");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const chartData = summary
    ? [
        {
          name: "Nộp bài",
          value: Math.round(summary.assignmentStats.submissionRate),
        },
        {
          name: "Điểm danh",
          value: Math.round(summary.attendanceStats.attendanceRate),
        },
      ]
    : [];

  const assignHasData = Boolean(
    summary && summary.assignmentStats.total > 0
  );
  const attendHasData = Boolean(
    summary && summary.attendanceStats.totalSessions > 0
  );

  const isTeacher = role === "teacher";

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-zinc-500 dark:text-zinc-400">
          Tổng quan hoạt động của bạn
        </p>
      </div>

      {err && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {err}
        </p>
      )}

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Lớp tham gia" value={String(summary.classCount)} />
          <StatCard
            label="Thông báo chưa đọc"
            value={String(summary.unreadNotifications)}
          />
          <StatCard
            label="Tỷ lệ nộp bài"
            value={`${summary.assignmentStats.submissionRate.toFixed(1)}%`}
            valueClass={ratePercentClass(
              summary.assignmentStats.submissionRate,
              assignHasData
            )}
            hint={
              !assignHasData
                ? "Chưa có bài được giao trong các lớp của bạn"
                : undefined
            }
          />
          <StatCard
            label="Tỷ lệ điểm danh"
            value={`${summary.attendanceStats.attendanceRate.toFixed(1)}%`}
            valueClass={ratePercentClass(
              summary.attendanceStats.attendanceRate,
              attendHasData
            )}
            hint={
              !attendHasData
                ? "Chưa có phiên điểm danh"
                : undefined
            }
          />
        </div>
      )}

      {isTeacher ? (
        <div className="space-y-6">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            {deadlines && <DeadlineWeekCalendar items={deadlines.items} />}
          </div>
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-4 font-medium">Deadline sắp tới (21 ngày)</h2>
            <ul className="space-y-2 text-sm">
              {deadlines?.items.length === 0 && (
                <li className="text-zinc-500">
                  Không có deadline trong khoảng này.
                </li>
              )}
              {deadlines?.items.map((a) => (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-100 px-3 py-2 dark:border-zinc-800"
                >
                  <div>
                    <p className="font-medium">{a.title}</p>
                    <p className="text-xs text-zinc-500">{a.className}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p>{new Date(a.deadline).toLocaleString("vi-VN")}</p>
                    <span
                      className={
                        a.submitted
                          ? "text-emerald-600"
                          : "text-amber-600 dark:text-amber-500"
                      }
                    >
                      {a.submitted ? "Đã nộp" : "Chưa nộp"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-4 font-medium">Biểu đồ nhanh</h2>
            <div className="h-56 w-full">
              {chartData.length > 0 && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar
                      dataKey="value"
                      fill="#059669"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-4 font-medium">Deadline sắp tới (21 ngày)</h2>
            <ul className="space-y-2 text-sm">
              {deadlines?.items.length === 0 && (
                <li className="text-zinc-500">
                  Không có deadline trong khoảng này.
                </li>
              )}
              {deadlines?.items.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-zinc-100 px-3 py-2 dark:border-zinc-800"
                >
                  <div>
                    <p className="font-medium">{a.title}</p>
                    <p className="text-xs text-zinc-500">{a.className}</p>
                  </div>
                  <div className="text-right text-xs">
                    <p>{new Date(a.deadline).toLocaleString("vi-VN")}</p>
                    <span
                      className={
                        a.submitted ? "text-emerald-600" : "text-amber-600"
                      }
                    >
                      {a.submitted ? "Đã nộp" : "Chưa nộp"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <Link
        href="/classes"
        className="inline-flex rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-600 dark:hover:bg-zinc-800"
      >
        Vào lớp học →
      </Link>
    </div>
  );
}

function StatCard({
  label,
  value,
  valueClass,
  hint,
}: {
  label: string;
  value: string;
  valueClass?: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-sm text-zinc-500">{label}</p>
      <p
        className={`mt-1 text-2xl font-semibold tabular-nums ${valueClass ?? ""}`}
      >
        {value}
      </p>
      {hint && (
        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
      )}
    </div>
  );
}
