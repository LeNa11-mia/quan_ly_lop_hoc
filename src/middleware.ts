import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const isPrefetch = request.headers.get('next-router-prefetch') === '1'
    || request.headers.get('purpose') === 'prefetch'
  if (isPrefetch) return supabaseResponse

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user }, error: authError } = await supabase.auth.getUser()
  const pathname = request.nextUrl.pathname

  // A transient auth network error must not turn an active session into a login redirect.
  if (authError && authError.status !== 400 && authError.status !== 401) return supabaseResponse

  // Bắt buộc đăng nhập nếu vào trang /gs hoặc /hs
  if (!user && (pathname.startsWith('/gs') || pathname.startsWith('/hs'))) {
    return NextResponse.redirect(new URL('/dang-nhap', request.url))
  }

  if (user) {
    // Lấy role từ bảng profiles
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle()

    const role = profile?.role || user.user_metadata?.role

    // Nếu vào trang Gia sư (/gs) mà không phải 'tutor' hoặc 'admin' -> Chuyển về trang Học sinh
    if (pathname.startsWith('/gs') && role !== 'tutor' && role !== 'admin') {
      return NextResponse.redirect(new URL('/hs/trang-chu', request.url))
    }

    // Nếu vào trang Học sinh (/hs) mà là 'tutor' hoặc 'admin' -> Chuyển sang Gia sư
    if (pathname.startsWith('/hs') && (role === 'tutor' || role === 'admin')) {
      return NextResponse.redirect(new URL('/gs/dashboard', request.url))
    }
  }

  return supabaseResponse
}

export const config = {
  matcher: ['/gs/:path*', '/hs/:path*'],
}
