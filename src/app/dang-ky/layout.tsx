import { Dancing_Script, Playfair_Display, Quicksand } from 'next/font/google'

const quicksand = Quicksand({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-auth-sans',
})

const dancingScript = Dancing_Script({
  subsets: ['latin', 'vietnamese'],
  weight: ['600', '700'],
  display: 'swap',
  variable: '--font-auth-hand',
})

const playfair = Playfair_Display({
  subsets: ['latin', 'vietnamese'],
  weight: ['600'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-auth-serif',
})

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${quicksand.variable} ${dancingScript.variable} ${playfair.variable}`}>{children}</div>
}
