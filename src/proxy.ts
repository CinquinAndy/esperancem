import { type NextRequest, NextResponse } from 'next/server'

/**
 * Jeton admin comparé sans sortie anticipée. Écrit quand ce fichier était un middleware sur l'edge (sans node:crypto) ;
 * depuis Next 16, le proxy tourne sur Node.js, mais ce code n'a besoin d'aucune API propre à l'un ou à l'autre.
 * La durée ne dépend que de la longueur du jeton attendu. Secret absent : rien ne passe.
 */
function isAdminToken(received: string | null, secret: string | undefined) {
	if (!received || !secret) return false
	const expected = `Bearer ${secret}`
	let diff = received.length ^ expected.length
	for (let i = 0; i < expected.length; i++)
		diff |= (received.charCodeAt(i) || 0) ^ expected.charCodeAt(i)
	return diff === 0
}

/**
 * Proxy (ex-middleware, renommé par Next 16) to secure endpoints and prevent external access to sensitive data
 */
export function proxy(request: NextRequest) {
	const { pathname } = request.nextUrl

	// Block direct access to admin endpoints from external sources
	if (pathname.startsWith('/api/admin/')) {
		// Check if request is from same origin
		const origin = request.headers.get('origin')
		const host = request.headers.get('host')

		// Allow only same-origin requests or requests with valid admin secret
		const authHeader = request.headers.get('authorization')
		const isAdminRequest = isAdminToken(authHeader, process.env.ADMIN_SECRET)

		if (!isAdminRequest && origin && origin !== `https://${host}`) {
			return NextResponse.json({ error: 'Access denied' }, { status: 403 })
		}
	}

	// Block access to any remaining PocketBase endpoints (should not exist anymore)
	if (pathname.startsWith('/api/pocketbase/')) {
		return NextResponse.json({ error: 'Endpoint not found' }, { status: 404 })
	}

	// Add security headers to all responses
	const response = NextResponse.next()

	// Security headers
	response.headers.set('X-Frame-Options', 'DENY')
	response.headers.set('X-Content-Type-Options', 'nosniff')
	response.headers.set('Referrer-Policy', 'origin-when-cross-origin')

	// Content Security Policy
	// Umami (src/app/layout.tsx) : le script vient de umami.wadefade.fr et y envoie les visites (/api/send).
	// 'unsafe-inline' reste : Next injecte des scripts en ligne et les pages sont prérendues (pas de nonce possible).
	// 'unsafe-eval' seulement avec `next dev` (React s'en sert en développement) ; le build de production n'en a pas besoin.
	const evalDev = process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''
	response.headers.set(
		'Content-Security-Policy',
		`default-src 'self'; script-src 'self'${evalDev} 'unsafe-inline' https://umami.wadefade.fr; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://api.esperancem.fr https://umami.wadefade.fr; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';`
	)

	return response
}

export const config = {
	matcher: [
		/*
		 * Match all request paths except for the ones starting with:
		 * - _next/static (static files)
		 * - _next/image (image optimization files)
		 * - favicon.ico (favicon file)
		 * - public files (images, etc.)
		 */
		'/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
	],
}
