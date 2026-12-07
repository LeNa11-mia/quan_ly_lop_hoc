'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus, Sprout } from 'lucide-react'
import { isGoogleDriveUrl } from '@/lib/google-drive'
import { createClient } from '@/lib/supabase/client'

interface Curriculum {
  id: string
  title: string
  grade_level: number | null
  description: string | null
  created_at: string
}

interface LessonMaterial {
  id: string
  title: string
  type: 'document' | 'homework'
  drive_url: string | null
}

interface CurriculumLesson {
  id: string
  curriculum_id: string
  order_no: number
  title: string
  description: string | null
  lesson_materials: LessonMaterial[]
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message)
  }
  return String(error)
}

export default function CurriculaManagementPage() {
  const supabase = createClient()
  const [curricula, setCurricula] = useState<Curriculum[]>([])
  const [selectedCurriculum, setSelectedCurriculum] = useState<Curriculum | null>(null)
  const [lessons, setLessons] = useState<CurriculumLesson[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingLessons, setLoadingLessons] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [newTitle, setNewTitle] = useState('')
  const [newGrade, setNewGrade] = useState('7')
  const [newDescription, setNewDescription] = useState('')
  const [lessonTitle, setLessonTitle] = useState('')
  const [lessonDescription, setLessonDescription] = useState('')
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [editingDescription, setEditingDescription] = useState('')
  const [materialLessonId, setMaterialLessonId] = useState<string | null>(null)
  const [materialTitle, setMaterialTitle] = useState('')
  const [materialType, setMaterialType] = useState<'document' | 'homework'>('document')
  const [materialUrl, setMaterialUrl] = useState('')

  const loadCurricula = useCallback(async () => {
    const { data, error } = await supabase
      .from('curricula')
      .select('id, title, grade_level, description, created_at')
      .order('created_at', { ascending: false })

    if (error) throw error
    return (data ?? []) as Curriculum[]
  }, [supabase])

  const loadLessons = useCallback(async (curriculumId: string) => {
    const { data, error } = await supabase
      .from('lessons')
      .select('id, curriculum_id, order_no, title, description, lesson_materials(id, title, type, drive_url)')
      .eq('curriculum_id', curriculumId)
      .order('order_no', { ascending: true })

    if (error) throw error
    return (data ?? []) as CurriculumLesson[]
  }, [supabase])

  const refreshCurricula = useCallback(async () => {
    const data = await loadCurricula()
    setCurricula(data)
    setSelectedCurriculum((current) => data.find((item) => item.id === current?.id) ?? data[0] ?? null)
    return data
  }, [loadCurricula])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const data = await loadCurricula()
        if (cancelled) return
        setCurricula(data)
        setSelectedCurriculum(data[0] ?? null)
        setErrorMessage(null)
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải danh sách giáo trình: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [loadCurricula])

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      if (!selectedCurriculum) {
        setLessons([])
        return
      }

      setLoadingLessons(true)
      try {
        const data = await loadLessons(selectedCurriculum.id)
        if (!cancelled) {
          setLessons(data)
          setErrorMessage(null)
        }
      } catch (error) {
        if (!cancelled) setErrorMessage(`Không thể tải các buổi học: ${getErrorMessage(error)}`)
      } finally {
        if (!cancelled) setLoadingLessons(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [loadLessons, selectedCurriculum])

  const handleCreateCurriculum = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const { data, error } = await supabase
        .from('curricula')
        .insert({
          title: newTitle.trim(),
          grade_level: newGrade ? Number(newGrade) : null,
          description: newDescription.trim() || null,
        })
        .select('id, title, grade_level, description, created_at')
        .single()

      if (error) throw error
      const refreshed = await refreshCurricula()
      const created = refreshed.find((item) => item.id === data.id)
      if (created) setSelectedCurriculum(created)
      setNewTitle('')
      setNewDescription('')
      setSuccessMessage('Đã tạo giáo trình mẫu.')
    } catch (error) {
      setErrorMessage(`Không thể tạo giáo trình: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleAddLesson = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedCurriculum) return
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const nextOrderNo = Math.max(0, ...lessons.map((lesson) => lesson.order_no)) + 1
      const { error } = await supabase.from('lessons').insert({
        curriculum_id: selectedCurriculum.id,
        order_no: nextOrderNo,
        title: lessonTitle.trim(),
        description: lessonDescription.trim() || null,
      })
      if (error) throw error

      setLessons(await loadLessons(selectedCurriculum.id))
      setLessonTitle('')
      setLessonDescription('')
      setSuccessMessage('Đã thêm buổi học vào giáo trình.')
    } catch (error) {
      setErrorMessage(`Không thể thêm buổi học: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const startEditingLesson = (lesson: CurriculumLesson) => {
    setEditingLessonId(lesson.id)
    setEditingTitle(lesson.title)
    setEditingDescription(lesson.description ?? '')
    setErrorMessage(null)
    setSuccessMessage(null)
  }

  const handleUpdateLesson = async (event: FormEvent<HTMLFormElement>, lessonId: string) => {
    event.preventDefault()
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const { data, error } = await supabase
        .from('lessons')
        .update({
          title: editingTitle.trim(),
          description: editingDescription.trim() || null,
        })
        .eq('id', lessonId)
        .select('id')
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('Không tìm thấy buổi học hoặc bạn không có quyền cập nhật.')

      if (selectedCurriculum) setLessons(await loadLessons(selectedCurriculum.id))
      setEditingLessonId(null)
      setSuccessMessage('Đã cập nhật buổi học.')
    } catch (error) {
      setErrorMessage(`Không thể cập nhật buổi học: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleAddMaterial = async (event: FormEvent<HTMLFormElement>, lessonId: string) => {
    event.preventDefault()
    if (!isGoogleDriveUrl(materialUrl.trim())) {
      setErrorMessage('Vui lòng nhập link Google Drive hoặc Google Docs hợp lệ (HTTPS).')
      return
    }
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const { error } = await supabase.from('lesson_materials').insert({
        lesson_id: lessonId,
        title: materialTitle.trim(),
        type: materialType,
        drive_url: materialUrl.trim(),
      })
      if (error) throw error

      if (selectedCurriculum) setLessons(await loadLessons(selectedCurriculum.id))
      setMaterialLessonId(null)
      setMaterialTitle('')
      setMaterialUrl('')
      setMaterialType('document')
      setSuccessMessage('Đã thêm link vào buổi học.')
    } catch (error) {
      setErrorMessage(`Không thể thêm tài liệu: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteMaterial = async (materialId: string) => {
    setSaving(true)
    setErrorMessage(null)
    setSuccessMessage(null)

    try {
      const { data, error } = await supabase
        .from('lesson_materials')
        .delete()
        .eq('id', materialId)
        .select('id')
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('Không tìm thấy tài liệu hoặc bạn không có quyền xóa.')

      if (selectedCurriculum) setLessons(await loadLessons(selectedCurriculum.id))
      setSuccessMessage('Đã xóa link tài liệu.')
    } catch (error) {
      setErrorMessage(`Không thể xóa tài liệu: ${getErrorMessage(error)}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 pb-6">
      <header className="rounded-3xl border border-white/80 bg-white/75 p-5 shadow-sm backdrop-blur-md sm:p-6">
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50/80 px-3 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-emerald-800"><Sprout className="h-3 w-3" />Gi&#225;o tr&#236;nh m&#7851;u &#183; Gia s&#432;</div>
        <h1 className="font-[var(--font-tutor-head)] text-2xl font-bold tracking-tight text-[#14532d] sm:text-3xl">Quản lý giáo trình mẫu</h1>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">
          Soạn giáo trình dùng chung cho các lớp, kèm tài liệu và bài tập qua Google Drive.
        </p>
        <button type="button" onClick={() => document.getElementById('curriculum-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })} className="mt-3 inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-100 px-4 py-2 text-xs font-bold text-emerald-900 shadow-sm transition hover:bg-emerald-200"><Plus className="h-4 w-4" />T&#7841;o gi&#225;o tr&#236;nh</button>
      </header>

      {errorMessage && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {successMessage}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(230px,.78fr)_minmax(0,1.55fr)] xl:gap-5">
        <section className="space-y-4 rounded-3xl border border-white/80 bg-white/75 p-4 shadow-sm backdrop-blur-md sm:p-5">
          <h2 className="text-lg font-semibold text-slate-800">Danh sách giáo trình</h2>
          <form id="curriculum-form" onSubmit={handleCreateCurriculum} className="space-y-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-3.5">
            <div>
              <label htmlFor="curriculum-title" className="mb-1 block text-sm font-medium text-slate-700">
                Tên giáo trình
              </label>
              <input
                id="curriculum-title"
                required
                maxLength={120}
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Ví dụ: Toán 7"
                className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div>
              <label htmlFor="curriculum-grade" className="mb-1 block text-sm font-medium text-slate-700">
                Khối lớp
              </label>
              <input
                id="curriculum-grade"
                type="number"
                min="1"
                max="12"
                value={newGrade}
                onChange={(event) => setNewGrade(event.target.value)}
                className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <div>
              <label htmlFor="curriculum-description" className="mb-1 block text-sm font-medium text-slate-700">
                Mô tả (không bắt buộc)
              </label>
              <textarea
                id="curriculum-description"
                rows={2}
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : '+ Tạo giáo trình'}
            </button>
          </form>

          {loading ? (
            <p className="text-sm text-slate-500">Đang tải giáo trình...</p>
          ) : curricula.length === 0 ? (
            <p className="text-sm text-slate-500">Chưa có giáo trình mẫu nào.</p>
          ) : (
            <ul className="space-y-2">
              {curricula.map((curriculum) => (
                <li key={curriculum.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCurriculum(curriculum)
                      setErrorMessage(null)
                      setSuccessMessage(null)
                    }}
                    aria-pressed={selectedCurriculum?.id === curriculum.id}
                    className={`w-full rounded-2xl border border-white/80 bg-white/65 p-3 text-left transition hover:border-emerald-200 hover:bg-emerald-50/60 ${
                      selectedCurriculum?.id === curriculum.id
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="block font-semibold">{curriculum.title}</span>
                    {curriculum.grade_level && (
                      <span className="mt-1 block text-xs text-slate-500">Khối {curriculum.grade_level}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-4 rounded-3xl border border-white/80 bg-white/75 p-4 shadow-sm backdrop-blur-md sm:p-5">
          {selectedCurriculum ? (
            <>
              <div className="border-b border-emerald-100/80 pb-3">
                <h2 className="text-lg font-semibold text-slate-800">
                  Các buổi học: <span className="text-emerald-700">{selectedCurriculum.title}</span>
                </h2>
                {selectedCurriculum.description && (
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 sm:text-sm">{selectedCurriculum.description}</p>
                )}
              </div>

              <form onSubmit={handleAddLesson} className="space-y-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
                <h3 className="text-sm font-semibold text-slate-700">Thêm buổi học mẫu</h3>
                <input
                  required
                  maxLength={160}
                  value={lessonTitle}
                  onChange={(event) => setLessonTitle(event.target.value)}
                  placeholder="Tiêu đề, ví dụ: Buổi 1 - Số hữu tỉ"
                  className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                />
                <textarea
                  rows={2}
                  value={lessonDescription}
                  onChange={(event) => setLessonDescription(event.target.value)}
                  placeholder="Mô tả nội dung buổi học (không bắt buộc)"
                  className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : '+ Thêm buổi'}
                </button>
              </form>

              {loadingLessons ? (
                <p className="text-sm text-slate-500">Đang tải buổi học...</p>
              ) : lessons.length === 0 ? (
                <p className="py-4 text-sm italic text-slate-500">Chưa có buổi học nào trong giáo trình này.</p>
              ) : (
                <ol className="space-y-3">
                  {lessons.map((lesson) => (
                    <li key={lesson.id} className="space-y-3 rounded-2xl border border-emerald-100/80 bg-white/70 p-4">
                      {editingLessonId === lesson.id ? (
                        <form onSubmit={(event) => void handleUpdateLesson(event, lesson.id)} className="space-y-2">
                          <label className="sr-only" htmlFor={`edit-lesson-title-${lesson.id}`}>Tên buổi học</label>
                          <input
                            id={`edit-lesson-title-${lesson.id}`}
                            required
                            maxLength={160}
                            value={editingTitle}
                            onChange={(event) => setEditingTitle(event.target.value)}
                            className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                          />
                          <label className="sr-only" htmlFor={`edit-lesson-description-${lesson.id}`}>Mô tả buổi học</label>
                          <textarea
                            id={`edit-lesson-description-${lesson.id}`}
                            rows={2}
                            value={editingDescription}
                            onChange={(event) => setEditingDescription(event.target.value)}
                            className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                          />
                          <div className="flex gap-2">
                            <button type="submit" disabled={saving} className="rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                              Lưu
                            </button>
                            <button type="button" onClick={() => setEditingLessonId(null)} className="rounded-md border px-3 py-1.5 text-xs">
                              Hủy
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="font-semibold text-slate-800">
                              Buổi {lesson.order_no}: {lesson.title}
                            </h3>
                            {lesson.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{lesson.description}</p>}
                          </div>
                          <button
                            type="button"
                            onClick={() => startEditingLesson(lesson)}
                            className="shrink-0 rounded-md border px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Sửa buổi học
                          </button>
                        </div>
                      )}

                      <div className="space-y-2 border-t border-emerald-100/80 pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-slate-700">
                            Tài liệu &amp; BTVN ({lesson.lesson_materials?.length ?? 0})
                          </h4>
                          <button
                            type="button"
                            onClick={() => {
                              setMaterialLessonId(materialLessonId === lesson.id ? null : lesson.id)
                              setMaterialTitle('')
                              setMaterialUrl('')
                              setMaterialType('document')
                              setErrorMessage(null)
                            }}
                            className="text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            {materialLessonId === lesson.id ? 'Đóng' : '+ Thêm link'}
                          </button>
                        </div>

                        {(lesson.lesson_materials ?? []).map((material) => (
                          <div key={material.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2">
                            <div className="min-w-0">
                              <span className={`mr-2 rounded px-2 py-0.5 text-xs font-medium ${
                                material.type === 'homework' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800'
                              }`}>
                                {material.type === 'homework' ? 'BTVN' : 'Tài liệu'}
                              </span>
                              {material.drive_url ? (
                                <a href={material.drive_url} target="_blank" rel="noopener noreferrer" className="break-all text-sm text-emerald-700 underline">
                                  {material.title}
                                </a>
                              ) : (
                                <span className="text-sm text-slate-700">{material.title}</span>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleDeleteMaterial(material.id)}
                              className="text-xs text-red-600 hover:underline disabled:opacity-50"
                            >
                              Xóa
                            </button>
                          </div>
                        ))}

                        {materialLessonId === lesson.id && (
                          <form onSubmit={(event) => void handleAddMaterial(event, lesson.id)} className="space-y-2 rounded-md border bg-white p-3">
                            <input
                              required
                              maxLength={120}
                              value={materialTitle}
                              onChange={(event) => setMaterialTitle(event.target.value)}
                              placeholder="Tên tài liệu hoặc bài tập"
                              className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                            />
                            <select
                              value={materialType}
                              onChange={(event) => setMaterialType(event.target.value as 'document' | 'homework')}
                              className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                            >
                              <option value="document">Tài liệu buổi học</option>
                              <option value="homework">Bài tập về nhà</option>
                            </select>
                            <input
                              required
                              type="url"
                              value={materialUrl}
                              onChange={(event) => setMaterialUrl(event.target.value)}
                              placeholder="https://drive.google.com/... hoặc https://docs.google.com/..."
                              className="w-full rounded-xl border border-emerald-100 bg-white/90 px-3 py-2 text-xs outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                            />
                            <button
                              type="submit"
                              disabled={saving}
                              className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                            >
                              {saving ? 'Đang lưu...' : 'Lưu link'}
                            </button>
                          </form>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500">
              {loading ? 'Đang tải giáo trình...' : 'Chọn một giáo trình bên trái để xem và quản lý các buổi học.'}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
