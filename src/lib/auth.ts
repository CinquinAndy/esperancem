/**
 * Centralized authentication utilities
 * Eliminates duplication of auth logic across API routes
 */
import { createHash, timingSafeEqual } from 'node:crypto'

export interface AuthResult {
	authorized: boolean
	error?: string
}

/**
 * Comparaison en temps constant : on compare les empreintes SHA-256 (même longueur)
 * pour que la durée ne dise rien du nombre de caractères justes.
 */
function sameSecret(received: string, expected: string): boolean {
	const a = createHash('sha256').update(received).digest()
	const b = createHash('sha256').update(expected).digest()
	return timingSafeEqual(a, b)
}

/**
 * Verify Bearer token authentication
 */
export function verifyBearerToken(
	request: Request,
	secretEnvVar: string,
	secretName: string
): AuthResult {
	const authHeader = request.headers.get('authorization')
	const secret = process.env[secretEnvVar]

	if (!secret) {
		return {
			authorized: false,
			error: `${secretName} not configured`,
		}
	}

	if (!authHeader || !sameSecret(authHeader, `Bearer ${secret}`)) {
		return {
			authorized: false,
			error: 'Invalid authorization header',
		}
	}

	return { authorized: true }
}

/**
 * Verify admin authentication
 */
export function verifyAdminAuth(request: Request): AuthResult {
	return verifyBearerToken(request, 'ADMIN_SECRET', 'Admin secret')
}

/**
 * Verify revalidation authentication
 */
export function verifyRevalidationAuth(request: Request): AuthResult {
	return verifyBearerToken(request, 'REVALIDATE_SECRET', 'Revalidation secret')
}
