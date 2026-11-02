import { Suspense } from 'react'
import ClassDetailClient from './ClassDetailClient'

async function ClassDetailWrapper({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ClassDetailClient classId={id} />
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-6 text-slate-500">Đang tải dữ liệu lớp học...</div>}>
      <ClassDetailWrapper params={params} />
    </Suspense>
  )
}