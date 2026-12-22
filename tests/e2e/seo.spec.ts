/**
 * Intégration SEO sur le vrai serveur : titres, description, canonical, Open Graph, Twitter, JSON-LD,
 * robots.txt et sitemap.xml tels que les voit un moteur de recherche. JavaScript est désactivé : on lit le
 * HTML envoyé par le serveur, pas la page après hydratation.
 */
import { expect, type Page, test } from '@playwright/test'

import { instantane } from './outils'

test.use({ javaScriptEnabled: false })

// biome-ignore lint/correctness/noEmptyPattern: Playwright exige un objet déstructuré en premier argument.
test.beforeEach(({}, info) => {
	test.skip(info.project.name !== 'bureau', 'indépendant de la taille d’écran')
})

// Lecture directe des attributs (pas toHaveText, qui normalise les espaces) : égalité stricte.
const meta = (page: Page, attr: string, nom: string) =>
	page.locator(`head meta[${attr}="${nom}"]`).getAttribute('content')
const titre = (page: Page) => page.locator('head title').textContent()

test('accueil : métadonnées du CMS (seo_metadata « home »)', async ({
	page,
}) => {
	const seo = instantane.seo_metadata[0]
	await page.goto('/')
	expect(await titre(page)).toBe(seo.title)
	expect(await meta(page, 'name', 'description')).toBe(seo.description)
	expect(await meta(page, 'name', 'keywords')).toBe(seo.keywords.join(','))
	expect(await meta(page, 'property', 'og:title')).toBe(seo.og_title)
	expect(await meta(page, 'property', 'og:description')).toBe(
		seo.og_description
	)
	expect(await meta(page, 'property', 'og:url')).toBe(seo.og_url)
	expect(await meta(page, 'name', 'twitter:card')).toBe('summary_large_image')
	expect(await meta(page, 'name', 'twitter:title')).toBe(seo.twitter_title)
	expect(await meta(page, 'name', 'twitter:site')).toBe(seo.twitter_site)
	expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(
		'https://esperancem.fr'
	)
	expect(await meta(page, 'property', 'og:image')).toMatch(
		/^https:\/\/esperancem\.fr\/opengraph-image\?/
	)
	expect(await page.locator('html').getAttribute('lang')).toBe('fr')
	expect(await meta(page, 'name', 'robots')).toBe('index, follow')
})

test('à propos : titre avec gabarit, chiffres de lecture dans la description Open Graph', async ({
	page,
}) => {
	await page.goto('/about')
	expect(await titre(page)).toBe(
		"À propos d'Espérance Masson - Autrice Dark Romance | Cœurs Sombres | Espérance Masson - Autrice"
	)
	const lectures = Number(
		instantane.wattpad_stats.find(s => s.book === 'coeurs-sombres')!
			.reads_complete
	)
	expect(await meta(page, 'property', 'og:description')).toContain(
		`plus de ${Math.floor(lectures / 1000)}k+ lecteurs`
	)
	expect(await meta(page, 'property', 'og:url')).toBe(
		'https://esperancem.fr/about'
	)
	expect(await meta(page, 'property', 'og:image')).toMatch(
		/^https:\/\/esperancem\.fr\/about\/opengraph-image\?/
	)
})

test('404 : non indexée', async ({ page }) => {
	const r = await page.goto('/page-inexistante-test-404')
	expect(r!.status()).toBe(404)
	await expect(
		page.locator('head meta[name="robots"][content="noindex"]')
	).toHaveCount(1)
})

test('JSON-LD : personne, roman et site, liens des réseaux du CMS', async ({
	page,
}) => {
	await page.goto('/')
	const ld = JSON.parse(
		(await page
			.locator('script[type="application/ld+json"]')
			.first()
			.textContent())!
	)
	const types = ld['@graph'].map((n: any) => n['@type'])
	expect(types).toEqual(['Person', 'Book', 'WebSite'])
	expect(ld['@graph'][0].sameAs).toEqual(
		instantane.social_links.map(r => r.url)
	)
	expect(ld['@graph'][1].aggregateRating).toBeUndefined()
})

test('robots.txt', async ({ request }) => {
	const texte = await (await request.get('/robots.txt')).text()
	expect(texte).toContain('User-Agent: *')
	expect(texte).toContain('Disallow: /api/')
	expect(texte).toContain('Sitemap: https://esperancem.fr/sitemap.xml')
	expect(texte).toContain('Host: https://esperancem.fr')
})

test('sitemap.xml : les deux pages publiques', async ({ request }) => {
	const r = await request.get('/sitemap.xml')
	expect(r.headers()['content-type']).toContain('xml')
	const adresses = [...(await r.text()).matchAll(/<loc>([^<]*)<\/loc>/g)]
	expect(adresses.map(m => m[1])).toEqual([
		'https://esperancem.fr',
		'https://esperancem.fr/about',
	])
})
