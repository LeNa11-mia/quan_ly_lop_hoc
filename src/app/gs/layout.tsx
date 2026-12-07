import { Suspense } from 'react'
import { Comfortaa, Nunito } from 'next/font/google'
import TutorSidebar from '@/components/TutorSidebar'
import { TutorCurtain, TutorPetals, TutorWindowScenery } from './TutorDecor'

const tutorBody = Nunito({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-tutor-body',
})

const tutorHead = Comfortaa({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-tutor-head',
})

export default function TutorLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className={`${tutorBody.variable} ${tutorHead.variable} tutor-layout relative isolate flex min-h-screen flex-col bg-[#fbfcf9]`}>
      <TutorCurtain />
      <TutorWindowScenery />
      <TutorPetals />
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-stretch gap-4 px-4 pb-16 pt-1 sm:px-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-6 lg:px-8">
        <Suspense fallback={<div className="hidden min-h-[500px] rounded-3xl border border-white/70 bg-white/75 lg:block" />}>
          <TutorSidebar />
        </Suspense>
        <main className="relative z-10 min-w-0 pb-32 pt-4 lg:pb-16 lg:pt-0">{children}</main>
      </div>
    </div>
  )
}
