'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BookOpen, CalendarDays, Info, Video } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface CurriculumOption {
  id: string
  title: string
  grade_level: number | null
}

interface ClassForm {
  name: string
  grade: string
  feePerSession: string
  deliveryMode: 'online' | 'offline'
  location: string
  meetLink: string
  showOfflineMeet: boolean
  startDate: string
  startTime: string
  totalSessions: string
  weekdays: number[]
  curriculumId: string
}

const weekDays = [
  { value: 1, label: 'Thứ Hai' },
  { value: 2, label: 'Thứ Ba' },
  { value: 3, label: 'Thứ Tư' },
  { value: 4, label: 'Thứ Năm' },
  { value: 5, label: 'Thứ Sáu' },
  { value: 6, label: 'Thứ Bảy' },
  { value: 7, label: 'Chủ Nhật' },
]

function getLocalDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function generateInviteCode(className: string) {
  const prefix = className
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'CLASS'
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
  return `${prefix}-${suffix}`
}

function buildSessionDates(startDate: string, weekdays: number[], totalSessions: number) {
  const count = Math.floor(totalSessions)
  if (!startDate || weekdays.length === 0 || !Number.isFinite(count) || count < 1) {
    return []
  }
  const dates: string[] = []
  const date = new Date(`${startDate}T12:00:00`)
  const selectedDays = new Set(weekdays)

  while (dates.length < count) {
    if (selectedDays.has(date.getDay() === 0 ? 7 : date.getDay())) {
      dates.push(getLocalDateString(date))
    }
    date.setDate(date.getDate() + 1)
  }
  return dates
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

function isValidHttpUrl(value: string) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

export default function CreateClassPage() {
  const router = useRouter()
  const supabase = useMemo(() => createClient(), [])
  const [form, setForm] = useState<ClassForm>({
    name: '',
    grade: '7',
    feePerSession: '150000',
    deliveryMode: 'online',
    location: '',
    meetLink: '',
    showOfflineMeet: false,
    startDate: '',
    startTime: '19:00',
    totalSessions: '12',
    weekdays: [2, 4],
    curriculumId: '',
  })
  const [curricula, setCurricula] = useState<CurriculumOption[]>([])
  const [loadingCurricula, setLoadingCurricula] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdClassId, setCreatedClassId] = useState<string | null>(null)

  useEffect(() => {
    const now = new Date()
    const startDate = getLocalDateString(now)
    const dateTimeout = window.setTimeout(() => setForm((current) => ({ ...current, startDate })), 0)

    let cancelled = false
    const loadCurricula = async () => {
      try {
        const { data, error: curriculaError } = await supabase
          .from('curricula')
          .select('id, title, grade_level')
          .order('title', { ascending: true })
        if (curriculaError) throw curriculaError
        if (!cancelled) setCurricula((data ?? []) as CurriculumOption[])
      } catch (loadError) {
        if (!cancelled) setError(`Không thể tải giáo trình mẫu: ${getErrorMessage(loadError)}`)
      } finally {
        if (!cancelled) setLoadingCurricula(false)
      }
    }
    void loadCurricula()
    return () => {
      window.clearTimeout(dateTimeout)
      cancelled = true
    }
  }, [supabase])

  const parsedSessionCount = useMemo(() => {
    const parsed = Number.parseInt(form.totalSessions, 10)
    if (!Number.isFinite(parsed) || parsed < 1) return 0
    return Math.min(parsed, 500)
  }, [form.totalSessions])

  const scheduleDates = useMemo(() => {
    if (!form.startDate || form.weekdays.length === 0) return []
    const count = form.curriculumId ? 1 : parsedSessionCount
    return buildSessionDates(form.startDate, form.weekdays, count)
  }, [form.startDate, form.weekdays, form.curriculumId, parsedSessionCount])

  const gradeCurricula = useMemo(
    () => curricula.filter((curriculum) => curriculum.grade_level === null || curriculum.grade_level === Number(form.grade)),
    [curricula, form.grade],
  )

  const selectedCurriculum = curricula.find((curriculum) => curriculum.id === form.curriculumId)

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!form.weekdays.length) {
      setError('Chọn ít nhất một ngày học trong tuần.')
      return
    }
    if (!form.curriculumId && parsedSessionCount < 1) {
      setError('Số buổi học phải lớn hơn hoặc bằng 1.')
      return
    }
    if (scheduleDates.length === 0) {
      setError('Không có buổi học nào trong khoảng ngày đã chọn.')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.')

      const { data: createdClass, error: insertError } = await supabase
        .from('classes')
        .insert({
          tutor_id: userData.user.id,
          name: form.name.trim(),
          grade: form.grade,
          fee_per_session: Number(form.feePerSession),
          fee_type: 'Theo buổi có mặt',
          start_date: form.startDate,
          is_online: form.deliveryMode === 'online',
          delivery_mode: form.deliveryMode,
          location: form.location.trim() || null,
          meet_link: form.meetLink.trim() || null,
          invite_code: generateInviteCode(form.name),
        })
        .select('id')
        .single()

      if (insertError) throw insertError
      if (!createdClass) throw new Error('Lớp chưa được tạo. Vui lòng thử lại.')
      setCreatedClassId(createdClass.id)

      if (form.curriculumId) {
        const { error: applyError } = await supabase.rpc('apply_curriculum_to_class_schedule', {
          p_class_id: createdClass.id,
          p_curriculum_id: form.curriculumId,
          p_start_date: form.startDate,
          p_weekdays: form.weekdays,
          p_start_time: form.startTime,
        })
        if (applyError) {
          throw new Error(`Lớp đã được tạo nhưng chưa áp dụng được giáo trình. ${applyError.message}`)
        }
      } else {
        const sessions = scheduleDates.map((sessionDate, index) => ({
          class_id: createdClass.id,
          title: `Buổi ${index + 1}`,
          session_date: sessionDate,
          start_time: form.startTime,
        }))
        const { error: sessionsError } = await supabase.from('sessions').insert(sessions)
        if (sessionsError) {
          throw new Error(`Lớp đã được tạo nhưng chưa tạo được lịch buổi học. ${sessionsError.message}`)
        }
      }

      router.push(`/gs/lop/${createdClass.id}`)
    } catch (submitError) {
      setError(`Không thể hoàn tất tạo lớp: ${getErrorMessage(submitError)}`)
    } finally {
      setLoading(false)
    }
  }

  const toggleWeekday = (weekday: number) => {
    setForm((current) => ({
      ...current,
      weekdays: current.weekdays.includes(weekday)
        ? current.weekdays.filter((day) => day !== weekday)
        : [...current.weekdays, weekday].sort((a, b) => a - b),
    }))
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-2 pb-12 pt-2 sm:px-4">
      <header className="relative overflow-hidden rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/80 via-white/95 to-teal-50/70 p-5 shadow-sm backdrop-blur-md">
        <svg
          viewBox="0 0 64 56"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1 h-12 w-14 select-none opacity-80"
        >
          <path d="M40 48C44 36 46 28 46 20" stroke="#86efac" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="36" cy="36" rx="5" ry="2.2" transform="rotate(-28 36 36)" fill="#bbf7d0" />
          <ellipse cx="52" cy="33" rx="4.5" ry="2" transform="rotate(24 52 33)" fill="#a7f3d0" />
          <circle cx="46" cy="14" r="4.5" fill="#fbcfe8" />
          <circle cx="40" cy="18" r="4.2" fill="#f9a8d4" />
          <circle cx="52" cy="18" r="4.2" fill="#f9a8d4" />
          <circle cx="42" cy="24" r="4.2" fill="#fbcfe8" />
          <circle cx="50" cy="24" r="4.2" fill="#fbcfe8" />
          <circle cx="46" cy="19" r="3" fill="#fde047" />
        </svg>
        <div className="relative z-10 flex items-center gap-3.5">
          <Link
            href="/gs/lop"
            aria-label="Quay lại danh sách lớp"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-emerald-200/80 bg-white text-slate-600 shadow-xs transition hover:bg-emerald-50"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
              Tạo lớp mới
            </h1>
            <p className="mt-0.5 text-xs font-medium text-slate-500 sm:text-sm">
              Điền thông tin cơ bản và lịch học. Có thể chỉnh sửa sau.
            </p>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}
      {createdClassId && (
        <Link
          href={`/gs/lop/${createdClassId}`}
          className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800"
        >
          Lớp đã được tạo. Mở trang lớp để tiếp tục <ArrowLeft className="h-4 w-4 rotate-180" />
        </Link>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(270px,0.8fr)]">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-3xl border border-emerald-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md sm:p-6"
        >
          <div className="space-y-4">
            <label className="block space-y-1.5 text-xs font-bold text-slate-600">
              Tên lớp
              <input
                required
                maxLength={100}
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Ví dụ: Toán 7A"
                className="w-full rounded-full border border-emerald-200/90 bg-white px-4 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs font-bold text-slate-600">
                Khối
                <select
                  value={form.grade}
                  onChange={(event) => setForm((current) => ({ ...current, grade: event.target.value, curriculumId: '' }))}
                  className="w-full rounded-full border border-emerald-200/90 bg-white px-4 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500"
                >
                  {Array.from({ length: 12 }, (_, index) => String(index + 1)).map((grade) => (
                    <option key={grade} value={grade}>
                      Lớp {grade}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-xs font-bold text-slate-600">
                Giáo trình mẫu (không bắt buộc)
                <select
                  value={form.curriculumId}
                  onChange={(event) => setForm((current) => ({ ...current, curriculumId: event.target.value }))}
                  disabled={loadingCurricula}
                  className="w-full rounded-full border border-emerald-200/90 bg-white px-4 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500 disabled:bg-slate-50"
                >
                  <option value="">{loadingCurricula ? 'Đang tải giáo trình...' : 'Không áp dụng giáo trình'}</option>
                  {gradeCurricula.map((curriculum) => (
                    <option key={curriculum.id} value={curriculum.id}>
                      {curriculum.title}
                      {curriculum.grade_level !== null ? ` · Khối ${curriculum.grade_level}` : ' · Dùng chung'}
                    </option>
                  ))}
                </select>
                {gradeCurricula.length === 0 && !loadingCurricula && (
                  <p className="mt-1 text-[11px] font-medium text-amber-700">Chưa có giáo trình mẫu cho khối {form.grade}. Bạn vẫn có thể tạo lớp theo lịch tuần.</p>
                )}
              </label>
            </div>
          </div>

          <section className="space-y-3">
            <h2 className="text-sm font-extrabold text-slate-800">Hình thức dạy</h2>
            <div className="grid grid-cols-2 gap-1.5 rounded-full border border-emerald-100 bg-emerald-50/60 p-1.5">
              {(['online', 'offline'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setForm((current) => ({ ...current, deliveryMode: mode }))}
                  aria-pressed={form.deliveryMode === mode}
                  className={`rounded-full px-3 py-2 text-sm font-bold transition ${
                    form.deliveryMode === mode
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                  }`}
                >
                  {mode === 'online' ? 'Online' : 'Offline'}
                </button>
              ))}
            </div>
            {form.deliveryMode === 'offline' && (
              <label className="block space-y-1.5 text-xs font-bold text-slate-600">
                Địa chỉ / phòng học
                <input
                  type="text"
                  value={form.location}
                  onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))}
                  placeholder="Ví dụ: 12 Nguyễn Trãi, phòng 204"
                  className="w-full rounded-full border border-emerald-200/90 bg-white px-4 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500"
                />
              </label>
            )}
            {(form.deliveryMode === 'online' || form.showOfflineMeet) && (
              <label className="block space-y-1.5 text-xs font-bold text-slate-600">
                Link Google Meet {form.deliveryMode === 'offline' && <span className="font-normal">(tùy chọn)</span>}
                <div className="relative">
                  <Video className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
                  <input
                    type="url"
                    value={form.meetLink}
                    onChange={(event) => setForm((current) => ({ ...current, meetLink: event.target.value }))}
                    placeholder="https://meet.google.com/... (có thể thêm sau)"
                    className="w-full rounded-full border border-emerald-200/90 bg-white py-2.5 pl-10 pr-4 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>
              </label>
            )}
            {form.deliveryMode === 'offline' && (
              <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={form.showOfflineMeet}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      showOfflineMeet: event.target.checked,
                      meetLink: event.target.checked ? current.meetLink : '',
                    }))
                  }
                  className="mt-0.5 accent-emerald-600"
                />
                Hiện link Meet cho học sinh khi lớp học offline
              </label>
            )}
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-800">Lịch học hằng tuần</h2>
              <p className="mt-1 text-xs text-slate-500">
                Chọn ngày học, giờ bắt đầu và số buổi muốn tạo. Nếu áp dụng giáo trình, số buổi sẽ lấy theo giáo trình.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {weekDays.map((day) => (
                <button
                  key={day.value}
                  type="button"
                  onClick={() => toggleWeekday(day.value)}
                  aria-pressed={form.weekdays.includes(day.value)}
                  className={`rounded-full border px-3 py-2 text-xs font-bold transition ${
                    form.weekdays.includes(day.value)
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-xs'
                      : 'border-emerald-100 bg-white text-slate-600 hover:bg-emerald-50/50'
                  }`}
                >
                  {day.label}
                </button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1.5 text-xs font-bold text-slate-600">
                Giờ học
                <input
                  type="time"
                  required
                  value={form.startTime}
                  onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))}
                  className="w-full rounded-full border border-emerald-200/90 bg-white px-4 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500"
                />
              </label>
              <label className="space-y-1.5 text-xs font-bold text-slate-600">
                Ngày bắt đầu
                <input
                  type="date"
                  required
                  value={form.startDate}
                  onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))}
                  className="w-full rounded-full border border-emerald-200/90 bg-white px-4 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500"
                />
              </label>
              <label className="space-y-1.5 text-xs font-bold text-slate-600">
                Số buổi học
                <input
                  type="number"
                  required={!form.curriculumId}
                  disabled={Boolean(form.curriculumId)}
                  min="1"
                  max="500"
                  step="1"
                  value={form.totalSessions}
                  onChange={(event) => setForm((current) => ({ ...current, totalSessions: event.target.value }))}
                  placeholder="Ví dụ: 30"
                  className="w-full rounded-full border border-emerald-200/90 bg-white px-4 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500 disabled:bg-slate-50 disabled:text-slate-400"
                />
              </label>
            </div>
          </section>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs font-bold text-slate-600">
              Học phí mỗi buổi (đ)
              <input
                type="number"
                required
                min="0"
                step="1000"
                value={form.feePerSession}
                onChange={(event) => setForm((current) => ({ ...current, feePerSession: event.target.value }))}
                className="w-full rounded-full border border-emerald-200/90 bg-white px-4 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-emerald-500"
              />
            </label>
            <div className="flex items-center gap-2.5 rounded-2xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-xs font-medium text-sky-900">
              <Info className="h-4 w-4 shrink-0 text-sky-600" />
              Học phí được tính theo số buổi học sinh có mặt.
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-emerald-100 pt-4 sm:flex-row">
            <Link
              href="/gs/lop"
              className="rounded-full border border-emerald-200 bg-white px-6 py-2.5 text-center text-sm font-bold text-slate-700 transition hover:bg-emerald-50"
            >
              Hủy
            </Link>
            <button
              type="submit"
              disabled={loading || Boolean(createdClassId) || !form.startDate || !form.weekdays.length || (!form.curriculumId && parsedSessionCount < 1)}
              className="flex-1 rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {loading ? 'Đang tạo lớp và lịch...' : 'Tạo lớp'}
            </button>
          </div>
        </form>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <section className="space-y-4 rounded-3xl border border-violet-200/80 bg-gradient-to-br from-violet-50/75 via-white/95 to-indigo-50/60 p-5 shadow-sm backdrop-blur-md">
            <h2 className="text-base font-extrabold text-slate-800">Sau khi tạo lớp</h2>
            <dl className="divide-y divide-dashed divide-violet-100 text-xs">
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Mã mời</dt>
                <dd className="font-semibold text-slate-400">Tự tạo sau khi lưu</dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Buổi học dự kiến</dt>
                <dd className="font-bold text-slate-800">
                  {selectedCurriculum ? `Theo giáo trình · ${selectedCurriculum.title}` : `${scheduleDates.length} buổi`}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">Danh sách buổi</dt>
                <dd className="font-bold text-slate-800">
                  {selectedCurriculum ? 'Có bài giảng mẫu' : 'Tạo theo lịch tuần'}
                </dd>
              </div>
              <div className="flex justify-between gap-3 py-2.5">
                <dt className="text-slate-500">{form.deliveryMode === 'offline' ? 'Địa điểm' : 'Meet'}</dt>
                <dd className="max-w-[65%] truncate text-right font-bold text-slate-800">
                  {form.deliveryMode === 'offline'
                    ? form.location || 'Chưa thêm địa điểm'
                    : isValidHttpUrl(form.meetLink) ? 'Đã thêm link' : form.meetLink ? 'Link chưa hợp lệ' : 'Chưa thêm link'}
                </dd>
              </div>
            </dl>
          </section>
          <div className="flex gap-2.5 rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/85 via-white/95 to-blue-50/65 p-4 text-xs font-medium text-sky-900 shadow-sm">
            <Info className="h-4 w-4 shrink-0 text-sky-600" />
            <p>Học sinh dùng mã mời để gửi yêu cầu vào lớp. Mã mời có thể sao chép trong trang chi tiết lớp.</p>
          </div>
          {scheduleDates.length > 0 && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-4 py-3 text-xs font-medium text-emerald-900">
              <CalendarDays className="h-4 w-4 shrink-0 text-emerald-600" />
              {selectedCurriculum ? (
                <>
                  <BookOpen className="h-4 w-4 shrink-0 text-emerald-600" /> Lịch giáo trình bắt đầu {scheduleDates[0]}
                </>
              ) : (
                `Dự kiến ${scheduleDates.length} buổi, từ ${scheduleDates[0]} đến ${scheduleDates[scheduleDates.length - 1]}`
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
