import type { Page } from '@playwright/test'

import instantane from '../donnees/pocketbase-instantane.json'

export { instantane }

/** Heure figée du navigateur pendant les tests (le fond WebGL et l'année affichée en dépendent). */
export const HEURE_FIXE = Date.parse('2026-11-03T12:00:00.000Z')

/** Pages publiques du site (src/app : /, /about et la page 404 ; aucune route dynamique). */
export const ROUTES = [
	{ chemin: '/', h1: 'autrice française de dark romance', id: 'accueil' },
	{ chemin: '/about', h1: 'Je suis Espérance Masson', id: 'a-propos' },
	{ chemin: '/page-inexistante-test-404', h1: 'Page non trouvée', id: '404' },
] as const

/** Seule erreur de console admise : le statut 404 du document, quand on ouvre la page 404 elle-même. */
export const CONSOLE_404 = [
	'Failed to load resource: the server responded with a status of 404 (Not Found)',
]
export const consoleAttendue = (id: (typeof ROUTES)[number]['id']) =>
	id === '404' ? CONSOLE_404 : []

const EXTERNES_BLOQUES =
	/umami\.wadefade\.fr|google-analytics|googletagmanager/i

export interface Journal {
	console: string[]
	externes: string[]
	nonGet: string[]
}

/**
 * Prépare la page : horloge figée (Date.now et new Date() sans argument ; page.clock fait expirer les
 * captures à cause de la boucle WebGL), mesure d'audience bloquée, requêtes autres que GET refusées et notées.
 */
export async function preparer(
	page: Page,
	heure: number = HEURE_FIXE
): Promise<Journal> {
	const journal: Journal = { console: [], externes: [], nonGet: [] }
	await page.addInitScript(t => {
		const Origine = Date
		class DateFigee extends Origine {
			constructor(...args: unknown[]) {
				if (args.length === 0) super(t)
				else super(...(args as [string]))
			}
			static now() {
				return t
			}
		}
		// biome-ignore lint/suspicious/noGlobalAssign: horloge figée dans la page pour des captures stables.
		Date = DateFigee as DateConstructor
	}, heure)
	await page.route('**/*', route => {
		const req = route.request()
		const url = req.url()
		if (req.method() !== 'GET' && req.method() !== 'HEAD') {
			journal.nonGet.push(`${req.method()} ${url}`)
			return route.abort()
		}
		if (EXTERNES_BLOQUES.test(url)) {
			// Réponse vide plutôt qu'un abandon : pas d'erreur « Failed to load resource » dans la console.
			journal.externes.push(url)
			return route.fulfill({
				body: '',
				contentType: 'application/javascript',
				status: 200,
			})
		}
		return route.continue()
	})
	page.on('console', m => {
		if (m.type() === 'error') journal.console.push(m.text())
	})
	page.on('pageerror', e => journal.console.push(String(e)))
	return journal
}

/**
 * Attend que les images visibles soient chargées et décodées, puis réellement peintes à l'écran.
 * Une simple pause ne suffit pas : sur une machine chargée, aucune trame n'est produite pendant 100 ms. L'image
 * est alors peinte pour la première fois hors écran, et Chromium la rééchantillonne autrement (133 762 pixels
 * d'écart sur la seconde couverture de l'accueil), avec un résultat stable d'une capture à l'autre.
 */
async function peindreVue(page: Page) {
	await page.evaluate(async () => {
		const trames = async (n: number) => {
			for (let i = 0; i < n; i++)
				await new Promise(r => requestAnimationFrame(r))
		}
		// Le défilement est pris en compte : les images paresseuses de cette vue commencent à charger.
		await trames(2)
		const visibles = [...document.images].filter(i => {
			const r = i.getBoundingClientRect()
			return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight
		})
		await Promise.all(
			visibles.map(async i => {
				if (!i.complete)
					await new Promise(r => {
						i.addEventListener('load', r, { once: true })
						i.addEventListener('error', r, { once: true })
					})
				await i.decode().catch(() => {})
			})
		)
		// La troisième trame ne démarre qu'une fois la première, avec ses images, passée au compositeur.
		await trames(3)
	})
}

/** Fait défiler toute la page en peignant chaque vue (images paresseuses), attend polices et images, revient en haut. */
export async function stabiliser(page: Page) {
	const hauteurVue = page.viewportSize()!.height
	for (let y = 0, i = 0; i < 80; i++) {
		const total = await page.evaluate(
			() => document.documentElement.scrollHeight
		)
		if (y >= total) break
		await page.evaluate(
			v => window.scrollTo({ behavior: 'instant', top: v }),
			y
		)
		await peindreVue(page)
		await page.waitForTimeout(100)
		y += Math.floor(hauteurVue * 0.8)
	}
	await page.evaluate(() => window.scrollTo({ behavior: 'instant', top: 0 }))
	await page.waitForLoadState('networkidle')
	await page.evaluate(async () => {
		await document.fonts.ready
		await Promise.all(
			[...document.images].map(i =>
				i.complete
					? i.decode().catch(() => {})
					: new Promise(r => {
							i.onload = i.onerror = r
						})
			)
		)
	})
	await peindreVue(page)
}
