import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import {
  resolveSession,
  evaluateRouteAccess,
  classifyRoute,
} from '@/lib/auth/session-guards'

const SESSION_COOKIES_TO_CLEAR = [
  'swift-session-role',
  'swift-session-staff-role',
  'swift-user-name',
  'swift-session-user-id',
  'swift_admin_elevated',
  'swift_active_shift_id',
  'swift-pending-staff-auth',
] as const

async function checkInactivePortalSession(
  resolvedSession: ReturnType<typeof resolveSession>,
  pathname: string,
  supabase: ReturnType<typeof createServerClient> | null
): Promise<void> {
  const routeClass = classifyRoute(pathname)
  const isProtectedPortal = routeClass === 'STAFF_PORTAL' || routeClass === 'ADMIN_PORTAL'

  if (!resolvedSession.isAuthenticated || !resolvedSession.userId || !isProtectedPortal) {
    return
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!supabaseUrl) {
    return
  }

  try {
    const lookupClient = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createSupabaseClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY)
      : supabase

    if (!lookupClient) {
      return
    }

    const { data: profile } = await lookupClient
      .from('profiles')
      .select('status')
      .eq('id', resolvedSession.userId)
      .maybeSingle()

    if (profile?.status !== 'Inactive' && profile?.status !== 'Suspended') {
      return
    }

    resolvedSession.isAuthenticated = false
    resolvedSession.role = null
    resolvedSession.isInactive = true

    if (supabase) {
      await supabase.auth.signOut().catch(() => {
        // Non-blocking sign-out
      })
    }
  } catch {
    // Fall through to layout-level server session check on lookup errors
  }
}

export async function updateSession(request: NextRequest) {
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-pathname', request.nextUrl.pathname)

  let supabaseResponse = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })

  let user = null
  let supabase: ReturnType<typeof createServerClient> | null = null

  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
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

      // IMPORTANT: Do not run any logic between createServerClient and
      // supabase.auth.getUser(). A simple mistake could make it hard to debug auth issues.
      const { data } = await supabase.auth.getUser()
      user = data?.user ?? null
    } catch (error) {
      console.error('Supabase middleware auth check error:', error)
    }
  }

  // Server Actions handle their own redirects and security; bypass middleware route redirects
  // to avoid unexpected 307 responses breaking the Next.js Server Action RPC protocol.
  if (request.headers.get('next-action')) {
    return supabaseResponse
  }

  // Evaluate route guard rules
  const resolvedSession = resolveSession(request.cookies, user)
  await checkInactivePortalSession(resolvedSession, request.nextUrl.pathname, supabase)

  const decision = evaluateRouteAccess(request.nextUrl.pathname, resolvedSession)

  if (decision.action === 'REDIRECT' && decision.destination) {
    const redirectUrl = new URL(decision.destination, request.url)
    const redirectResponse = NextResponse.redirect(redirectUrl, {
      status: decision.statusCode || 307,
    })

    // Forward any updated cookies to the redirect response
    for (const cookie of supabaseResponse.cookies.getAll()) {
      redirectResponse.cookies.set(cookie.name, cookie.value)
    }

    // Explicitly purge SWIFT session cookies when terminating an inactive account session
    if (resolvedSession.isInactive) {
      for (const cookieName of SESSION_COOKIES_TO_CLEAR) {
        redirectResponse.cookies.delete(cookieName)
      }
    }

    return redirectResponse
  }

  return supabaseResponse
}
