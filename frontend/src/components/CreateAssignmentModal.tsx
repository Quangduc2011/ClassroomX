"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import "react-quill/dist/quill.snow.css";

const ReactQuill = dynamic(() => import("react-quill"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[200px] items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950">
      Đang tải trình soạn thảo…
    </div>
  ),
});

const quillModules = {
  toolbar: [
    ["bold", "italic", "underline"],
    [{ list: "ordered" }, { list: "bullet" }],
    ["link"],
    ["clean"],
  ],
};

function isRichTextEmpty(html: string) {
  const t = html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .trim();
  return t.length === 0;
}

type Props = {
  open: boolean;
  onClose: () => void;
  classId: string;
  onCreated: () => void;
};

export function CreateAssignmentModal({
  open,
  onClose,
  classId,
  onCreated,
}: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [deadline, setDeadline] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [localErr, setLocalErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setTitle("");
      setDescription("");
      setDeadline("");
      setLocalErr(null);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalErr(null);
    if (!title.trim()) {
      setLocalErr("Nhập tiêu đề bài tập.");
      return;
    }
    if (isRichTextEmpty(description)) {
      setLocalErr("Nhập mô tả (có thể dùng in đậm, link…).");
      return;
    }
    if (!deadline) {
      setLocalErr("Chọn hạn nộp.");
      return;
    }
    setSubmitting(true);
    try {
      await api(`/api/classes/${classId}/assignments`, {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || null,
          deadline: new Date(deadline).toISOString(),
        }),
      });
      onCreated();
      onClose();
    } catch (ex) {
      setLocalErr(ex instanceof Error ? ex.message : "Tạo bài thất bại");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 px-3 py-8 sm:py-12"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-assignment-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl rounded-2xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 rounded-lg px-2 py-1 text-xl leading-none text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          aria-label="Đóng"
        >
          ×
        </button>

        <div className="border-b border-zinc-200 px-5 pb-4 pt-5 dark:border-zinc-800">
          <h2
            id="create-assignment-title"
            className="text-lg font-semibold tracking-tight"
          >
            Giao bài mới
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Soạn nội dung gọn trong khung bên trái; hạn nộp và thao tác bên phải.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-5">
          <div className="mx-auto grid max-w-3xl gap-6 md:grid-cols-2 md:gap-8">
            <div className="min-w-0 space-y-4">
              <div>
                <label className="text-sm font-medium">Tiêu đề</label>
                <input
                  className="mt-1 w-full max-w-xl rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950"
                  placeholder="Ví dụ: Bài tập chương 2"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium">Mô tả</label>
                <div className="max-w-xl rounded-lg border border-zinc-300 dark:border-zinc-600 [&_.ql-container]:min-h-[200px] [&_.ql-editor]:min-h-[200px]">
                  <ReactQuill
                    theme="snow"
                    value={description}
                    onChange={setDescription}
                    modules={quillModules}
                    placeholder="In đậm, in nghiêng, danh sách, chèn link tài liệu…"
                  />
                </div>
              </div>
            </div>

            <div className="flex min-w-0 flex-col space-y-4 md:border-l md:border-zinc-200 md:pl-8 dark:md:border-zinc-800">
              <div>
                <label className="text-sm font-medium">Hạn nộp</label>
                <input
                  type="datetime-local"
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-950"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  required
                />
              </div>
              <p className="text-xs text-zinc-500">
                Học sinh sẽ nhận thông báo khi bài được tạo. Mô tả hỗ trợ định
                dạng cơ bản (HTML an toàn khi hiển thị).
              </p>
              {localErr && (
                <p className="text-sm text-red-600 dark:text-red-400">
                  {localErr}
                </p>
              )}
              <div className="mt-auto flex flex-wrap gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium dark:border-zinc-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? "Đang tạo…" : "Tạo bài tập"}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
