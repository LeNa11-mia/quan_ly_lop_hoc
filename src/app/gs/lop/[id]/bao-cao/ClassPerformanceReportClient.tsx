'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { TutorClassBackLink, TutorClassNavigation } from '@/components/TutorClassNavigation'

interface StudentSummary {
  student_id: string
  full_name: string
  email: string
  total_present: number
  total_absent: number
  total_late: number
  avg_score: number
  total_submissions: number
  violation_count: number
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

export default function ClassPerformanceReportClient({ classId }: { classId: string }) {
  const supabase = createClient()
  const [report, setReport] = useState<StudentSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const fetchReport = async () => {
      try {
        const { data, error } = await supabase.rpc('get_class_performance_summary', {
          p_class_id: classId,
        })
        if (error) throw error

        const rows = (data ?? []) as Record<string, unknown>[]
        if (!cancelled) {
          setReport(rows.map((row) => {
            const rawEmail = String(row.email || '').trim()
            const rawName = String(row.full_name || '').trim()
            return {
              student_id: String(row.student_id),
              full_name: rawName && rawName !== rawEmail ? rawName : 'Học sinh',
              email: rawEmail,
              total_present: Number(row.total_present || 0),
              total_absent: Number(row.total_absent || 0),
              total_late: Number(row.total_late || 0),
              avg_score: Number(row.avg_score || 0),
              total_submissions: Number(row.total_submissions || 0),
              violation_count: Number(row.violation_count || 0),
            }
          }))
          setErrorMessage(null)
        }
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải báo cáo: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void fetchReport()
    return () => {
      cancelled = true
    }
  }, [classId, supabase])

  if (loading) {
    return <div className="p-6 text-center text-slate-500">Đang tổng hợp dữ liệu báo cáo...</div>
  }

  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-6 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Báo cáo học tập &amp; chuyên cần</h1>
          <p className="mt-1 text-sm text-slate-500">
            Theo dõi kết quả học tập và chuyên cần của từng học sinh trong lớp.
          </p>
        </div>
        <TutorClassBackLink classId={classId} />
      </header>

      <TutorClassNavigation classId={classId} active="report" />

      {errorMessage && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {errorMessage ? null : report.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-slate-50 p-8 text-center text-sm text-slate-500">
          Chưa có dữ liệu thống kê cho lớp học này.
        </div>
      ) : (
        <div className="min-w-0 max-w-full overflow-x-auto rounded-xl border bg-white shadow-sm">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b bg-slate-50 font-semibold text-slate-600">
                <th scope="col" className="px-3 py-3">Họ tên học sinh</th>
                <th scope="col" className="whitespace-nowrap px-2.5 py-3 text-center">Đã nộp BTVN</th>
                <th scope="col" className="whitespace-nowrap px-2.5 py-3 text-center">ĐTB bài tập</th>
                <th scope="col" className="whitespace-nowrap px-2.5 py-3 text-center">Có mặt</th>
                <th scope="col" className="whitespace-nowrap px-2.5 py-3 text-center">Vắng</th>
                <th scope="col" className="whitespace-nowrap px-2.5 py-3 text-center">Đi muộn</th>
                <th scope="col" className="whitespace-nowrap px-2.5 py-3 text-center">Vi phạm</th>
                <th scope="col" className="whitespace-nowrap px-3 py-3 text-center">Đánh giá</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.map((student) => {
                const isGood = student.avg_score >= 8 && student.violation_count === 0
                const needsAttention = student.violation_count > 1 || (student.avg_score > 0 && student.avg_score < 6)

                return (
                  <tr key={student.student_id} className="transition hover:bg-slate-50">
                    <td className="max-w-[200px] px-3 py-3">
                      <div className="truncate font-semibold text-slate-900">{student.full_name}</div>
                      {student.email && (
                        <div className="truncate text-xs text-slate-400">{student.email}</div>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-center font-medium">{student.total_submissions} bài</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-center">
                      <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${
                        student.avg_score >= 8
                          ? 'bg-emerald-100 text-emerald-800'
                          : student.avg_score >= 6
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}>
                        {student.avg_score > 0 ? `${student.avg_score} / 10` : 'Chưa có điểm'}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-center font-semibold text-emerald-700">{student.total_present} buổi</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-center font-semibold text-red-700">{student.total_absent} buổi</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-center font-semibold text-amber-700">{student.total_late} buổi</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-center">
                      {student.violation_count > 0 ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                          {student.violation_count} lần
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">0</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-center">
                      {isGood ? (
                        <span className="inline-block rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                          Phong độ tốt
                        </span>
                      ) : needsAttention ? (
                        <span className="inline-block rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                          Cần nhắc nhở
                        </span>
                      ) : (
                        <span className="inline-block rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                          Bình thường
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
