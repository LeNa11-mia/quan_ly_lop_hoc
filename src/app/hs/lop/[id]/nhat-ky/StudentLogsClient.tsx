'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

interface StudentLog {
  id: string
  log_type: 'violation' | 'praise' | 'note'
  title: string
  description: string | null
  points_deducted: number
  created_at: string
}

interface ClassInfo {
  id: string
  name: string
  delivery_mode: 'online' | 'offline' | null
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

function CornerBlossom({ position = 'bottom-right' }: { position?: 'bottom-right' | 'top-right' }) {
  return (
    <svg
      viewBox="0 0 80 56"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute h-12 w-16 select-none opacity-75 ${
        position === 'top-right' ? 'right-2 top-1 -scale-y-100' : 'bottom-1 right-2'
      }`}
    >
      <path
        d="M10 46C28 38 46 28 68 10"
        stroke="#86efac"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <ellipse cx="34" cy="34" rx="5" ry="2.4" transform="rotate(-24 34 34)" fill="#bbf7d0" />
      <ellipse cx="50" cy="24" rx="4.5" ry="2.2" transform="rotate(-35 50 24)" fill="#a7f3d0" />
      <circle cx="58" cy="18" r="4" fill="#fbcfe8" />
      <circle cx="58" cy="18" r="1.5" fill="#fde047" />
      <circle cx="67" cy="11" r="3" fill="#bae6fd" />
      <circle cx="44" cy="34" r="2.8" fill="#f9a8d4" />
    </svg>
  )
}

const logTypeLabels: Record<StudentLog['log_type'], string> = {
  violation: 'Vi phạm',
  praise: 'Khen thưởng',
  note: 'Ghi chú',
}

const logTypeStyles: Record<StudentLog['log_type'], string> = {
  violation: 'bg-rose-50 text-rose-600 border border-rose-200/80',
  praise: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
  note: 'bg-amber-50 text-amber-700 border border-amber-200/80',
}

export default function StudentLogsClient({ classId }: { classId: string }) {
  const supabase = useMemo(() => createClient(), [])
  const [classInfo, setClassInfo] = useState<ClassInfo | null>(null)
  const [logs, setLogs] = useState<StudentLog[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const fetchLogs = useCallback(async () => {
    const { data: userData, error: userError } = await supabase.auth.getUser()
    if (userError) throw userError
    if (!userData.user) throw new Error('Vui lòng đăng nhập để xem nhật ký.')

    const [classRes, logsRes] = await Promise.all([
      supabase
        .from('classes')
        .select('id, name, delivery_mode')
        .eq('id', classId)
        .maybeSingle(),
      supabase
        .from('student_logs')
        .select('id, log_type, title, description, points_deducted, created_at')
        .eq('class_id', classId)
        .eq('student_id', userData.user.id)
        .order('created_at', { ascending: false }),
    ])

    if (classRes.error) throw classRes.error
    if (logsRes.error) throw logsRes.error
    setClassInfo((classRes.data as ClassInfo | null) ?? null)
    setLogs((logsRes.data ?? []) as StudentLog[])
  }, [classId, supabase])

  useEffect(() => {
    let cancelled = false

    const loadLogs = async () => {
      try {
        await fetchLogs()
        if (!cancelled) setErrorMessage(null)
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(`Không thể tải nhật ký: ${getErrorMessage(error)}`)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadLogs()
    return () => {
      cancelled = true
    }
  }, [fetchLogs])

  const violationCount = logs.filter((l) => l.log_type === 'violation').length
  const praiseCount = logs.filter((l) => l.log_type === 'praise').length
  const noteCount = logs.filter((l) => l.log_type === 'note').length

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-2 pb-14 pt-2 sm:px-4">
      <section className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white/95 to-blue-50/75 p-5 shadow-sm backdrop-blur-md">
        <CornerBlossom position="bottom-right" />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl font-extrabold tracking-tight text-slate-800 sm:text-2xl">
              {classInfo?.name ?? 'Lớp học'}
            </h1>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              Hình thức: {classInfo?.delivery_mode === 'offline' ? 'Offline' : 'Online'}
            </span>
          </div>

          <Link
            href="/hs/trang-chu#classes"
            className="rounded-full border border-emerald-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-emerald-50"
          >
            ← Danh sách lớp
          </Link>
        </div>

        <nav
          aria-label="Điều hướng lớp học"
          className="mt-4 flex flex-wrap items-center gap-2 border-t border-emerald-100/80 pt-3.5"
        >
          <Link
            href={`/hs/lop/${classId}`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Bài học
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-1.5 text-xs font-bold text-rose-700">
            🌱 Nhật ký học tập
          </span>
          <Link
            href={`/hs/lop/${classId}/hoc-phi`}
            className="rounded-full border border-emerald-100 bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-800"
          >
            Học phí &amp; Nhật ký
          </Link>
        </nav>
      </section>

      {errorMessage && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white/95 to-indigo-50/65 p-5 shadow-sm backdrop-blur-md">
          <p className="text-xs font-semibold text-slate-500">Tổng ghi chú</p>
          <p className="mt-2 text-3xl font-extrabold text-blue-600">{noteCount}</p>
          <p className="mt-2 text-xs text-slate-500">Nhận xét &amp; nhắc nhở từ gia sư</p>
        </div>

        <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/90 via-white/95 to-teal-50/65 p-5 shadow-sm backdrop-blur-md">
          <p className="text-xs font-semibold text-slate-500">Khen thưởng</p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-600">{praiseCount}</p>
          <p className="mt-2 text-xs text-slate-500">Ghi nhận tích cực trong lớp</p>
        </div>

        <div className="rounded-3xl border border-rose-200/80 bg-gradient-to-br from-rose-50/90 via-white/95 to-pink-50/65 p-5 shadow-sm backdrop-blur-md">
          <p className="text-xs font-semibold text-slate-500">Vi phạm</p>
          <p className="mt-2 text-3xl font-extrabold text-rose-500">{violationCount} lỗi</p>
          <p className="mt-2 text-xs text-slate-500">Số lần vi phạm được ghi nhận</p>
        </div>
      </section>

      <section className="relative overflow-hidden rounded-3xl border border-teal-200/80 bg-gradient-to-br from-teal-50/65 via-white/95 to-emerald-50/55 p-5 shadow-sm backdrop-blur-md">
        <CornerBlossom position="bottom-right" />
        <h2 className="mb-4 text-base font-extrabold text-slate-800">
          🌱 Nhật ký vi phạm &amp; ghi chú
        </h2>

        {loading ? (
          <p className="text-sm text-slate-500">Đang tải nhật ký...</p>
        ) : errorMessage ? null : logs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-emerald-200 bg-white/70 p-6 text-center text-xs text-slate-500">
            Bạn chưa có ghi nhận nào trong lớp học này. Hãy tiếp tục duy trì nhé!
          </div>
        ) : (
          <ul className="space-y-3">
            {logs.map((log) => (
              <li
                key={log.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-emerald-100 bg-white/90 p-4"
              >
                <div className="min-w-0">
                  <span className={`mb-2 inline-block rounded-full px-3 py-0.5 text-xs font-bold ${logTypeStyles[log.log_type]}`}>
                    {logTypeLabels[log.log_type]}
                  </span>
                  <h3 className="font-bold text-slate-800">{log.title}</h3>
                  {log.description && (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{log.description}</p>
                  )}
                  {log.points_deducted > 0 && (
                    <p className="mt-2 text-xs font-bold text-rose-600">
                      Điểm bị trừ: {log.points_deducted}
                    </p>
                  )}
                </div>
                <time className="shrink-0 text-xs text-slate-400">
                  {new Date(log.created_at).toLocaleString('vi-VN')}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
