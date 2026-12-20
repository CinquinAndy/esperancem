import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/**
 * Contrôle de santé du conteneur (Coolify) : le serveur Next répond.
 * Ne lit ni PocketBase ni Wattpad et ne dit rien de la configuration : une panne du CMS ne doit pas
 * faire refuser un déploiement ni redémarrer le site, qui sert alors ses pages déjà générées.
 * L'état détaillé reste sur /api/health et /api/wattpad-stats/health.
 */
export function GET() {
	return NextResponse.json(
		{ status: 'ok' },
		{ headers: { 'Cache-Control': 'no-store' } }
	)
}
