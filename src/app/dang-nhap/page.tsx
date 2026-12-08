'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Eye, EyeOff, Flower2, Heart, LockKeyhole, UserRound } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  BotanicalDecor,
  CardBotanical,
  CurtainHeader,
  FloatingPetals,
  HangingDecor,
} from './decorations'

export default function LoginPage() {
  const router = useRouter()
  const supabase = createClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const { data, error: loginError } = await supabase.auth.signInWithPassword({ email, password })
      if (loginError) throw loginError

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle()

      const userRole = profile?.role || data.user.user_metadata?.role
      router.push(userRole === 'admin' || userRole === 'tutor' ? '/gs/dashboard' : '/hs/trang-chu')
    } catch {
      setError('Email hoặc mật khẩu không chính xác. Vui lòng thử lại nhé.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="scene-root">
      <div className="scene-glow-orbs" aria-hidden="true">
        <span className="scene-orb scene-orb-sky" />
        <span className="scene-orb scene-orb-rose" />
        <span className="scene-orb scene-orb-green" />
      </div>

      <FloatingPetals />
      <CurtainHeader />
      <HangingDecor />
      <BotanicalDecor />

      <section className="scene-main" aria-label="Đăng nhập Cửa Sổ Tri Thức">
        <div className="scene-card">
          <div className="scene-card-glow" aria-hidden="true" />
          <CardBotanical />

          <div className="scene-grid">
            <div className="scene-welcome">
              <div className="scene-eyebrow">
                <span>Cổng bước vào lớp học</span>
              </div>

              <div className="scene-title">
                <h1>Đăng Nhập</h1>
                <p className="scene-title-sage">để vào</p>
                <p className="scene-title-rose">học nào</p>
              </div>

              <p className="scene-description">
                Mở ra khung cửa sổ tri thức ngập tràn hương hoa và những bài học bổ ích mỗi ngày.
              </p>

              <div className="scene-feature-pill">
                <Heart size={16} fill="currentColor" aria-hidden="true" />
                <span>Khu vườn yên ả của bạn</span>
              </div>
            </div>

            <div className="scene-form-column">
              <form className="scene-form" onSubmit={handleLogin}>
                {error && <div className="scene-error" role="alert">{error}</div>}

                <div className="scene-field">
                  <label className="scene-user-label" htmlFor="email">
                    <span>Tài khoản</span>
                    <i>người dùng</i>
                  </label>
                  <div className="scene-input-wrap">
                    <UserRound className="scene-input-icon" size={19} aria-hidden="true" />
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="Nhập email của bạn..."
                    />
                  </div>
                </div>

                <div className="scene-field">
                  <div className="scene-label-row">
                    <label htmlFor="password">Mật khẩu</label>
                  </div>
                  <div className="scene-password-wrap">
                    <LockKeyhole className="scene-input-icon" size={19} aria-hidden="true" />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="••••••••"
                    />
                    <button
                      className="scene-eye"
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </div>

                <div className="scene-actions">
                  <button className="scene-submit" type="submit" disabled={loading}>
                    <span>{loading ? 'Đang đăng nhập...' : 'ĐĂNG NHẬP'}</span>
                    {!loading && <ArrowRight size={19} aria-hidden="true" />}
                  </button>
                  <Link className="scene-register" href="/dang-ky">
                    <Flower2 size={16} fill="currentColor" aria-hidden="true" />
                    <span>Đăng ký tài khoản</span>
                  </Link>
                </div>
              </form>
            </div>
          </div>

          <div className="scene-footer">
            <span><i /> Không gian học tập ấm áp</span>
            <span className="scene-footer-brand">Cửa Sổ Tri Thức</span>
          </div>
        </div>
      </section>
    </main>
  )
}
