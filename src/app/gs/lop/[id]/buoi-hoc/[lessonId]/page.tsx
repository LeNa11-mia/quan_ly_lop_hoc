import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

interface PageProps {
  params: Promise<{ id: string; lessonId: string }>
}

export default async function Page({ params }: PageProps) {
  const { id: classId, lessonId: sessionId } = await params
  const supabase = await createClient()

  const [{ data: classData }, { data: session }] = await Promise.all([
    supabase.from('classes').select('name').eq('id', classId).maybeSingle(),
    supabase
      .from('sessions')
      .select('id, title, session_date, start_time, note')
      .eq('id', sessionId)
      .eq('class_id', classId)
      .maybeSingle(),
  ])

  if (!classData || !session) notFound()

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-white p-6 shadow-sm">
        <div>
          <p className="text-sm text-slate-500">{classData.name}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-800">{session.title}</h1>
          <p className="mt-2 text-sm text-slate-600">
            Ngày học: {session.session_date}
            {session.start_time ? ` · ${session.start_time}` : ''}
          </p>
          {session.note && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{session.note}</p>}
        </div>
        <Link
          href={`/gs/lop/${classId}`}
          className="text-sm text-slate-600 underline hover:text-slate-900"
        >
          Quay lại lớp học
        </Link>
      </header>

      <section className="space-y-3 rounded-xl border bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-slate-800">Tài liệu và bài giảng</h2>
        <p className="text-sm text-slate-600">
          Tài liệu hiện được quản lý theo lớp học và dùng chung cho các buổi học trong lớp.
        </p>
        <Link
          href={`/gs/lop/${classId}#lesson-materials`}
          className="inline-flex rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Quản lý tài liệu của lớp
        </Link>
      </section>
    </div>
  )
}