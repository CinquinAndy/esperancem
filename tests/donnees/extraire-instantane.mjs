#!/usr/bin/env node

/**
 * Refait l'instantané PocketBase des tests (tests/donnees/pocketbase-instantane.json) à partir du site en
 * production : la lecture anonyme de PocketBase est refusée (403), on relit donc le HTML public rendu par
 * Next, qui contient le contenu du CMS tel qu'il s'affiche. GET seulement, aucun secret.
 *   node tests/donnees/extraire-instantane.mjs [https://esperancem.fr]
 * Le HTML est lu avec le Chromium de Playwright, JavaScript désactivé (une fois : bunx playwright install chromium).
 * Après l'avoir relancé, régénérer les captures de référence (`bun run test:visuel:maj`) et relire l'écart.
 *
 * Les dates sont figées : les chiffres Wattpad sont datés après le relevé committé
 * (src/data/wattpad-releve.json) pour que l'affichage les retienne, quel que soit le jour du test.
 */

import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const base = (process.argv[2] || 'https://esperancem.fr').replace(/\/$/, '')
const sortie = join(
	dirname(fileURLToPath(import.meta.url)),
	'pocketbase-instantane.json'
)
const DATE = '2026-11-03 12:00:00.000Z'
// Postérieure à tout relevé committé plausible : la valeur de l'instantané l'emporte (pickBest, display.ts).
const DATE_CHIFFRES = '2099-01-01 00:00:00.000Z'

const navigateur = await chromium.launch()
// JavaScript désactivé : on lit le HTML envoyé par le serveur, pas la page après hydratation.
const contexte = await navigateur.newContext({
	javaScriptEnabled: false,
	userAgent: 'esperancem-tests-instantane',
})

async function page(chemin) {
	const p = await contexte.newPage()
	const r = await p.goto(base + chemin, { waitUntil: 'domcontentloaded' })
	if (!r.ok()) throw new Error(`${chemin} : ${r.status()}`)
	return p
}
const interieur = async l => {
	const total = await l.count()
	if (total !== 1) throw new Error(`élément attendu une fois, trouvé ${total}`)
	return l.innerHTML()
}
/** Le <div> placé juste après l'élément (frère immédiat seulement). */
const divSuivant = l => l.locator('xpath=following-sibling::*[1][self::div]')

let n = 0
const contenu = (page, section, key, content) => ({
	content,
	created: DATE,
	id: `contenu${String(++n).padStart(8, '0')}`,
	is_active: true,
	key,
	order: n,
	page,
	section,
	updated: DATE,
})

// Accueil
const $a = await page('/')
const h1 = $a.locator('main h1')
const livres = $a.locator('main div.rounded-2xl.border')
if ((await livres.count()) !== 2)
	throw new Error(
		`2 blocs livre attendus sur l'accueil, ${await livres.count()} trouvés`
	)
const livre = async i => {
	const $l = livres.nth(i)
	const bouton = $l.locator('xpath=./a')
	return {
		bouton: await interieur(bouton.locator('xpath=./span')),
		description: await interieur(divSuivant($l.locator('h2').first())),
		titre: await interieur($l.locator('h2').first()),
		url: await bouton.getAttribute('href'),
	}
}
const l1 = await livre(0)
const l2 = await livre(1)
const titreClassements = livres.nth(0).locator('h3')
const site_content = [
	contenu('home', 'hero', 'main_title', await interieur(h1)),
	contenu('home', 'hero', 'main_description', await interieur(divSuivant(h1))),
	contenu('home', 'book', 'book_title', l1.titre),
	contenu('home', 'book', 'book_description', l1.description),
	contenu('home', 'book', 'rankings_title', await interieur(titreClassements)),
	contenu('home', 'book', 'wattpad_button', l1.bouton),
	contenu('home', 'book', 'wattpad_url', l1.url),
	contenu('home', 'book', 'book_title_2', l2.titre),
	contenu('home', 'book', 'book_description_2', l2.description),
	contenu('home', 'book', 'wattpad_button_2', l2.bouton),
	contenu('home', 'book', 'wattpad_url_2', l2.url),
]

// À propos
const $p = await page('/about')
const h1p = $p.locator('main h1')
site_content.push(
	contenu('about', 'hero', 'main_title', await interieur(h1p)),
	contenu('about', 'hero', 'biography', await interieur(divSuivant(h1p)))
)
const h2p = $p.locator('main h2')
if ((await h2p.count()) !== 2)
	throw new Error(
		`2 titres de livre attendus sur /about, ${await h2p.count()} trouvés`
	)
const courriel = await $p
	.locator('main a[href^="mailto:"]')
	.first()
	.getAttribute('href')
site_content.push(
	contenu('about', 'book', 'book_title', await interieur(h2p.nth(0))),
	contenu(
		'about',
		'book',
		'book_description',
		await interieur(divSuivant(h2p.nth(0)))
	),
	contenu('about', 'book', 'book_title_2', await interieur(h2p.nth(1))),
	contenu(
		'about',
		'book',
		'book_description_2',
		await interieur(divSuivant(h2p.nth(1)))
	),
	contenu('about', 'contact', 'email', courriel.replace(/^mailto:/, ''))
)

// Pied de page : le copyright (texte du CMS ou valeur de repli, identiques à l'écran).
const pied = $a.locator('footer div.text-zinc-500').last()
site_content.push(contenu('layout', 'site', 'copyright', await interieur(pied)))

// Réseaux : ordre, libellé et lien tels qu'affichés sur l'accueil (le libellé vient de l'aria-label).
const ICONES = {
	instagram: 'InstagramIcon',
	tiktok: 'TikTokIcon',
	wattpad: 'WattpadIcon',
}
const social_links = []
for (const [i, lien] of (
	await $a.locator('main div.mt-6.flex.gap-6 a').all()
).entries()) {
	const url = await lien.getAttribute('href')
	const platform = Object.keys(ICONES).find(p => url.includes(p))
	if (!platform) throw new Error(`réseau inconnu : ${url}`)
	social_links.push({
		created: DATE,
		display_name: (await lien.getAttribute('aria-label')).replace(
			/^Suivez Espérance Masson sur /,
			''
		),
		icon: ICONES[platform],
		id: `reseau${String(i + 1).padStart(9, '0')}`,
		is_active: true,
		order: i + 1,
		platform,
		updated: DATE,
		url,
		username: '',
	})
}

// Classements : « #1 catégorie (16/06/2025) », triés par date décroissante comme PocketBase (sort: -date).
const wattpad_rankings = (
	await divSuivant(titreClassements).locator('xpath=./p').allTextContents()
)
	.filter(t => t.startsWith('#'))
	.map((t, i) => {
		const m = t.match(/^#(\d+)\s+(.+?)\s+\((\d{2})\/(\d{2})\/(\d{4})\)$/)
		if (!m) throw new Error(`classement illisible : ${t}`)
		return {
			category: m[2],
			created: DATE,
			// Midi UTC : la date affichée (fr-FR) reste la même quel que soit le fuseau du serveur.
			date: `${m[5]}-${m[4]}-${m[3]} 12:00:00.000Z`,
			id: `classement${String(i + 1).padStart(5, '0')}`,
			is_active: true,
			position: Number(m[1]),
		}
	})

// Métadonnées SEO de l'accueil (generateMetadata de src/app/page.tsx).
const meta = (attr, nom) =>
	$a.locator(`head meta[${attr}="${nom}"]`).getAttribute('content')
const seo_metadata = [
	{
		created: DATE,
		description: await meta('name', 'description'),
		id: 'seoaccueil00001',
		is_active: true,
		keywords: (await meta('name', 'keywords')).split(','),
		og_description: await meta('property', 'og:description'),
		og_title: await meta('property', 'og:title'),
		og_url: await meta('property', 'og:url'),
		page: 'home',
		title: await $a.locator('head title').textContent(),
		twitter_creator: await meta('name', 'twitter:creator'),
		twitter_description: await meta('name', 'twitter:description'),
		twitter_site: await meta('name', 'twitter:site'),
		twitter_title: await meta('name', 'twitter:title'),
		updated: DATE,
	},
]
await navigateur.close()

// Chiffres Wattpad tels que les sert la production.
const stats = (await (await fetch(`${base}/api/wattpad-stats`)).json()).data
const wattpad_stats = ['coeurs-sombres', 'au-prix-du-silence'].map(
	(book, i) => {
		const s = stats[book]
		return {
			book,
			created: DATE,
			id: `stats${String(i + 1).padStart(10, '0')}`,
			is_active: true,
			parts: String(s.parts),
			reads: s.reads,
			reads_complete: String(s.readsComplete),
			updated: DATE_CHIFFRES,
			votes: String(s.votes),
		}
	}
)

const instantane = {
	_source: `${base} (HTML public), relevé le ${new Date().toISOString().slice(0, 10)}`,
	seo_metadata,
	site_content,
	site_settings: [],
	social_links,
	wattpad_rankings,
	wattpad_stats,
}
writeFileSync(sortie, `${JSON.stringify(instantane, null, '\t')}\n`)
console.log(
	`${sortie} : ${site_content.length} contenus, ${social_links.length} réseaux, ${wattpad_rankings.length} classements`
)
