import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Ressources des images de partage (src/app/opengraph-image.tsx, src/app/about/opengraph-image.tsx), lues sur le
 * disque : le rendu ne dépend ni du réseau ni des réglages par défaut de next/og, qui changent avec Next 16.
 *
 * Police : Noto Sans Regular (sous-ensemble latin, v27, licence SIL OFL 1.1), le fichier même que Next 15 passait
 * par défaut à ImageResponse (next/dist/compiled/@vercel/og), déclaré comme lui en graisse 700 sous le nom
 * « sans serif ». Les titres « bold » et l'auteur « italic » s'affichent donc avec ce seul fichier, comme avant.
 */
export async function policesOpenGraph() {
	const data = await readFile(
		join(process.cwd(), 'src/assets/og/noto-sans-v27-latin-regular.ttf')
	)
	return [
		{
			data,
			name: 'sans serif',
			style: 'normal' as const,
			weight: 700 as const,
		},
	]
}

/** Couverture du livre (public/cover_on_book.jpg) en data URL, sans requête vers le site. */
export async function couvertureOpenGraph() {
	const data = await readFile(join(process.cwd(), 'public/cover_on_book.jpg'))
	return `data:image/jpeg;base64,${data.toString('base64')}`
}

/** Portrait (public/avatar.jpeg) en data URL, sans requête vers le site. */
export async function portraitOpenGraph() {
	const data = await readFile(join(process.cwd(), 'public/avatar.jpeg'))
	return `data:image/jpeg;base64,${data.toString('base64')}`
}
