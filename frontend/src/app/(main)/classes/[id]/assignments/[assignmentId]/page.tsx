"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/store/auth";
import { SafeHtml } from "@/components/SafeHtml";

function looksLikeHtml(s: string) {
  return /<[a-z][\s\S]*>/i.test(s);
}

type AssignmentDetail = {
  id: string;
  title: string;
  description: string | null;
  attachmentUrl: string | null;
  deadline: string;
  createdAt: string;
  class: { id: string; name: string };
  myRole: "teacher" | "student";
  status?: string;
  mySubmission: {
    id: string;
    content: string | null;
    fileUrl: string | null;
    grade: unknown;
    comment: string | null;
    submittedAt: string;
  } | null;
  submissions: {
    id: string;
    userId: string;
    content: string | null;
    fileUrl: string | null;
    grade: unknown;
    comment: string | null;
    submittedAt: string;
    user: {
      id: string;
      displayName: string;
      email: string;
      avatarUrl: string | null;
    };
  }[];
};

export default function AssignmentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const classId = params.id as string;
  const assignmentId = params.assignmentId as string;
  const accessToken = useAuthStore((s) => s.accessToken);

  const [data, setData] = useState<AssignmentDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const a = await api<AssignmentDetail>(
      `/api/assignments/${assignmentId}`
    );
    setData(a);
    if (a.mySubmission?.content) setContent(a.mySubmission.content);
    if (a.mySubmission?.fileUrl) setFileUrl(a.mySubmission.fileUrl);
  }, [assignmentId]);

  useEffect(() => {
    load().catch((e) => setErr(e instanceof Error ? e.message : "Lỗi"));
  }, [load]);

  async function onPickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !accessToken) return;
    if (!file.type.startsWith("image/")) {
      setErr("Chỉ chấp nhận file ảnh");
      return;
    }
    setErr(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const base = process.env.NEXT_PUBLIC_API_URL ?? "";
      const res = await fetch(
        `${base}/api/upload?folder=submissions`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}` },
          body: fd,
          credentials: "include",
        }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(
          typeof j.error === "string" ? j.error : "Upload thất bại"
        );
      }
      const j = (await res.json()) as { url: string };
      setFileUrl(j.url);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Upload lỗi");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!data || data.myRole !== "student") return;
    const textOk = content.trim().length > 0;
    if (!textOk && !fileUrl) {
      setErr("Nhập nội dung hoặc đính kèm ảnh");
      return;
    }
    setErr(null);
    setSubmitting(true);
    try {
      await api(`/api/assignments/${assignmentId}/submit`, {
        method: "POST",
        body: JSON.stringify({
          content: textOk ? content.trim() : null,
          fileUrl: fileUrl ?? null,
        }),
      });
      await load();
      router.refresh();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Gửi thất bại");
    } finally {
      setSubmitting(false);
    }
  }

  if (!data) {
    return (
      <p className="text-zinc-500">{err ?? "Đang tải…"}</p>
    );
  }

  const late = new Date(data.deadline) < new Date() && !data.mySubmission;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link
        href={`/classes/${classId}`}
        className="text-sm text-emerald-600 hover:underline"
      >
        ← {data.class.name}
      </Link>

      <div>
        <h1 className="text-2xl font-semibold">{data.title}</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Hạn nộp:{" "}
          <strong>{new Date(data.deadline).toLocaleString("vi-VN")}</strong>
          {data.status && (
            <span className="ml-2 rounded bg-zinc-200 px-2 py-0.5 text-xs dark:bg-zinc-800">
              {data.status}
            </span>
          )}
        </p>
      </div>

      {data.description && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-medium text-zinc-500">Mô tả</h2>
          {looksLikeHtml(data.description) ? (
            <SafeHtml
              html={data.description}
              className="prose prose-sm dark:prose-invert mt-2 max-w-none text-zinc-800 dark:text-zinc-200 [&_a]:text-emerald-600 [&_a]:underline dark:[&_a]:text-emerald-400"
            />
          ) : (
            <p className="mt-2 whitespace-pre-wrap text-sm">{data.description}</p>
          )}
        </div>
      )}

      {data.attachmentUrl && (
        <p className="text-sm">
          <a
            href={data.attachmentUrl}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-emerald-600 hover:underline dark:text-emerald-400"
          >
            Tệp đính kèm của giáo viên →
          </a>
        </p>
      )}

      {err && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {err}
        </p>
      )}

      {data.myRole === "student" && (
        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <h2 className="font-medium">Nộp bài</h2>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Viết bài làm của bạn…"
            rows={6}
            disabled={late}
            className="w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950"
          />
          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-600">
              {uploading ? "Đang tải ảnh…" : "Đính kèm ảnh"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploading || late}
                onChange={onPickImage}
              />
            </label>
            {fileUrl && (
              <span className="text-xs text-zinc-500">
                Đã có ảnh —{" "}
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-600 underline"
                >
                  xem
                </a>
                <button
                  type="button"
                  className="ml-2 text-red-600"
                  onClick={() => setFileUrl(null)}
                >
                  xóa
                </button>
              </span>
            )}
          </div>
          {late && (
            <p className="text-sm text-amber-600">Đã quá hạn nộp bài.</p>
          )}
          <button
            type="submit"
            disabled={submitting || late}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {submitting ? "Đang gửi…" : "Gửi bài"}
          </button>
          {data.mySubmission && (
            <div className="mt-4 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-700">
              <p className="text-zinc-500">
                Đã nộp lúc{" "}
                {new Date(data.mySubmission.submittedAt).toLocaleString("vi-VN")}
              </p>
              {data.mySubmission.grade != null && (
                <p className="mt-2 text-emerald-600">
                  Điểm: <strong>{String(data.mySubmission.grade)}</strong>
                </p>
              )}
              {data.mySubmission.comment && (
                <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                  Nhận xét: {data.mySubmission.comment}
                </p>
              )}
            </div>
          )}
        </form>
      )}

      {data.myRole === "teacher" && data.submissions.length > 0 && (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-medium">Bài đã nộp</h2>
          <ul className="mt-3 space-y-4">
            {data.submissions.map((s) => (
              <li
                key={s.id}
                className="rounded-xl border border-zinc-100 p-3 dark:border-zinc-800"
              >
                <div className="flex items-center gap-2">
                  {s.user.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={s.user.avatarUrl}
                      alt=""
                      className="h-8 w-8 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-200 text-xs font-medium dark:bg-zinc-700">
                      {s.user.displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div>
                    <p className="text-sm font-medium">{s.user.displayName}</p>
                    <p className="text-xs text-zinc-500">{s.user.email}</p>
                  </div>
                </div>
                {s.content && (
                  <p className="mt-2 whitespace-pre-wrap text-sm">{s.content}</p>
                )}
                {s.fileUrl && (
                  <a
                    href={s.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-block text-sm text-emerald-600 underline"
                  >
                    Xem ảnh / file đính kèm
                  </a>
                )}
                <p className="mt-2 text-xs text-zinc-500">
                  {new Date(s.submittedAt).toLocaleString("vi-VN")}
                  {s.grade != null && (
                    <span className="ml-2 font-medium text-emerald-600">
                      Điểm: {String(s.grade)}
                    </span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
