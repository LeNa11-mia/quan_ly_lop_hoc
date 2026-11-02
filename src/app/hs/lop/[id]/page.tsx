import { Suspense } from 'react'
import StudentClassDetailClient from './StudentClassDetailClient'

async function StudentClassDetailWrapper({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <StudentClassDetailClient classId={id} />
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải dữ liệu lớp học...</div>}>
      <StudentClassDetailWrapper params={params} />
    </Suspense>
  )
}