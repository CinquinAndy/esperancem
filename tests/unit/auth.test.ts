/**
 * Vérification des jetons des routes protégées (src/lib/auth.ts).
 */
import { afterEach, describe, expect, test } from 'bun:test'

import { verifyAdminAuth, verifyRevalidationAuth } from '@/lib/auth'

const avant = { ...process.env }
afterEach(() => {
	process.env = { ...avant }
})

const requete = (authorization?: string) =>
	new Request('https://esperancem.fr/api/admin/wattpad-stats', {
		headers: authorization ? { authorization } : {},
	})

describe('jeton Bearer', () => {
	test('jeton exact : accepté', () => {
		process.env.ADMIN_SECRET = 'secret-de-test-admin'
		expect(verifyAdminAuth(requete('Bearer secret-de-test-admin'))).toEqual({
			authorized: true,
		})
	})

	test('jeton absent, faux, plus court ou plus long : refusé', () => {
		process.env.ADMIN_SECRET = 'secret-de-test-admin'
		for (const h of [
			undefined,
			'Bearer ',
			'Bearer secret-de-test-admi',
			'Bearer secret-de-test-admin2',
			'Bearer SECRET-DE-TEST-ADMIN',
			'secret-de-test-admin',
		])
			expect(verifyAdminAuth(requete(h)).authorized).toBe(false)
	})

	test('secret non configuré : tout est refusé, même « Bearer undefined »', () => {
		delete process.env.ADMIN_SECRET
		delete process.env.REVALIDATE_SECRET
		expect(verifyAdminAuth(requete('Bearer undefined')).authorized).toBe(false)
		expect(verifyAdminAuth(requete('Bearer ')).authorized).toBe(false)
		expect(verifyRevalidationAuth(requete('Bearer undefined')).authorized).toBe(
			false
		)
	})

	test('chaque route lit son propre secret', () => {
		process.env.ADMIN_SECRET = 'a'.repeat(32)
		process.env.REVALIDATE_SECRET = 'b'.repeat(32)
		expect(
			verifyRevalidationAuth(requete(`Bearer ${'a'.repeat(32)}`)).authorized
		).toBe(false)
		expect(
			verifyRevalidationAuth(requete(`Bearer ${'b'.repeat(32)}`)).authorized
		).toBe(true)
	})
})
