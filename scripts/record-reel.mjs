import { expect, chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';

const { WP_URL, WP_USER, WP_PASS, REEL_SEARCH, REEL_SKUS, REEL_COST = '12.50' } = process.env;
const skus = ( REEL_SKUS ?? '' ).split( ',' ).map( ( sku ) => sku.trim() ).filter( Boolean );
const searchTerm = REEL_SEARCH?.trim() || skus.join( ' OR ' );
if ( ! WP_URL || ! WP_USER || ! WP_PASS || skus.length !== 2 || searchTerm.length > 100 ||
	new Set( skus ).size !== 2 || ! /^\d+(\.\d+)?$/.test( REEL_COST ) || ! Number.isFinite( Number( REEL_COST ) ) || Number( REEL_COST ) <= 0 ) {
	throw new Error( 'Set WP_URL, WP_USER, WP_PASS, two distinct REEL_SKUS and a positive REEL_COST. The search must be at most 100 characters (see .env.example).' );
}

const base = new URL( WP_URL.endsWith( '/' ) ? WP_URL : WP_URL + '/' );
const editor = new URL( 'wp-admin/edit.php?post_type=product&page=bulk-cogs-editor', base );
const rawDir = './recordings/raw';
const manifest = rawDir + '/latest.json';
const viewport = { width: 540, height: 960 };
const pause = ( ms ) => new Promise( ( resolve ) => setTimeout( resolve, ms ) );
const ignoreHTTPSErrors = process.env.REEL_IGNORE_HTTPS_ERRORS === '1';
const browser = await chromium.launch();

async function login() {
	const context = await browser.newContext( { ignoreHTTPSErrors } );
	try {
		const page = await context.newPage();
		await page.goto( new URL( 'wp-login.php', base ).href );
		await page.locator( '#user_login' ).fill( WP_USER );
		await page.locator( '#user_pass' ).fill( WP_PASS );
		await page.locator( '#wp-submit' ).click();
		await page.waitForURL( ( url ) => url.origin === base.origin && url.pathname.includes( '/wp-admin/' ) );
		// Keep the authenticated storage state in memory.
		return await context.storageState();
	} finally {
		await context.close();
	}
}

async function frame( locator, block = 'center' ) {
	await locator.evaluate( ( element, alignment ) => {
		element.scrollIntoView( { behavior: 'smooth', block: alignment, inline: 'nearest' } );
	}, block );
	await pause( 400 );
}

async function ring( locator ) {
	await locator.evaluate( ( element ) => {
		element.classList.add( 'reel-ring' );
		setTimeout( () => element.classList.remove( 'reel-ring' ), 950 );
	} );
}

async function click( locator ) {
	await frame( locator );
	await ring( locator );
	await locator.click();
	await pause( 500 );
}

try {
	const storageState = await login();
	await mkdir( rawDir, { recursive: true } );
	const context = await browser.newContext( {
		storageState,
		ignoreHTTPSErrors,
		viewport,
		deviceScaleFactor: 2,
		recordVideo: { dir: rawDir, size: { width: 1080, height: 1920 } },
	} );
	let video;
	let readyAt;
	let startedAt;
	try {
		context.setDefaultTimeout( 10000 );
		const page = await context.newPage();
		video = page.video();
		startedAt = performance.now();
		await page.goto( editor.href, { waitUntil: 'domcontentloaded' } );
		const find = page.locator( '#dkbce-get-products' );
		await expect( find ).toBeEnabled();
		const collapse = page.locator( '#collapse-button[aria-expanded="true"]' );
		if ( await collapse.isVisible() ) {
			await collapse.click();
		}
		await page.addStyleTag( { content: `
			#adminmenumain, #wpadminbar, #wpfooter, #screen-meta-links,
			#wpbody-content > :is(.notice, .updated, .error, .update-nag),
			.dkbce-wrap > :is(.notice, .updated, .error):not(#dkbce-alert) {
				display: none !important;
			}
			html.wp-toolbar { padding-top: 0 !important; }
			#wpcontent { margin-inline-start: 0 !important; padding-inline: 12px !important; }
			#dkbce-preview-content [data-column]:not([data-column="0"], [data-column="2"], [data-column="5"], [data-column="6"]) {
				display: none !important;
			}
			#dkbce-preview-content .dkbce-preview-table { min-width: 0 !important; }
			#dkbce-preview-content .dkbce-preview-table [data-column] { position: static; }
			.reel-ring { outline: 3px solid #2271b1 !important; outline-offset: 3px; }
		` } );
		const search = page.locator( '#dkbce-search' );
		await search.fill( searchTerm );
		await page.locator( '#dkbce-filter-panel > summary' ).click();
		const [ searchResponse ] = await Promise.all( [
			page.waitForResponse( ( response ) => new URL( response.url() ).pathname.endsWith( '/wp-admin/admin-ajax.php' ) &&
				response.request().postData()?.includes( 'dkbce_get_products' ) ),
			find.click(),
		] );
		const result = await searchResponse.json();
		if ( ! result.success ) {
			throw new Error( result.data?.message || 'WordPress could not search for demo products.' );
		}
		if ( result.data.count !== 2 ) {
			throw new Error( `WooCommerce found ${ result.data.count } products for "${ searchTerm }". Set REEL_SKUS to two demo SKUs and leave REEL_SEARCH blank to search both automatically.` );
		}
		const table = page.locator( '#dkbce-preview-content .dkbce-preview-table' );
		const rows = table.locator( 'tbody tr' );
		await expect( rows ).toHaveCount( 2, { timeout: 15000 } );
		const visibleSkus = await rows.locator( '[data-column="3"]' ).allTextContents();
		if ( visibleSkus.map( ( sku ) => sku.trim() ).sort().join( '\n' ) !== skus.sort().join( '\n' ) ) {
			throw new Error( 'Search results must contain the two configured demo SKUs.' );
		}

		await table.evaluate( ( element ) => element.scrollIntoView( { block: 'center' } ) );
		readyAt = performance.now();
		await pause( 2000 );
		for ( const checkbox of await table.locator( 'tbody .dkbce-product-select' ).all() ) {
			await click( checkbox );
		}
		const value = page.locator( '#dkbce-value' );
		await frame( value );
		await page.locator( '#dkbce-action-kind' ).selectOption( 'set' );
		await ring( value );
		await value.fill( REEL_COST );
		const apply = page.locator( '#dkbce-apply' );
		await expect( apply ).toBeEnabled( { timeout: 15000 } );
		await expect( table.locator( '.dkbce-product-select:checked' ) ).toHaveCount( 2 );
		await expect( page.locator( '#dkbce-selected-only' ) ).toBeChecked();
		await frame( table );
		await pause( 2000 );

		await click( apply );
		await expect( page.locator( '#dkbce-confirm' ) ).toBeVisible();
		await page.locator( '.dkbce-confirm-rollback-mode input' ).check();
		const operation = page.locator( '#dkbce-operation' );
		await click( page.locator( '#dkbce-confirm-apply' ) );
		await operation.waitFor( { state: 'visible' } );
		await frame( operation );
		await expect( operation.locator( ':scope > p' ).filter( { hasText: /^2 products updated\b/ } ) )
			.toBeVisible( { timeout: 60000 } );
		await frame( operation );
		await pause( 700 );
		await click( operation.getByRole( 'button', { name: 'View changed products', exact: true } ) );
		const history = page.locator( '#dkbce-history' );
		const review = history.getByRole( 'button', { name: 'Review rollback', exact: true } );
		await click( review );
		const rollback = history.locator( '.dkbce-rollback-confirm' );
		await frame( rollback );
		await ring( rollback );
		await pause( 650 );
		await click( history.getByRole( 'button', { name: 'Back to product changes', exact: true } ) );
		const changes = history.locator( '.dkbce-history-table:visible' );
		await expect( changes.locator( 'tbody tr' ) ).toHaveCount( 2 );
		await frame( changes );
		await pause( Math.max( 2000, 19500 - ( performance.now() - readyAt ) ) );
	} finally {
		await context.close();
	}
	const rawFile = await video.path();
	const trim = ( readyAt - startedAt ) / 1000 + 0.2;
	await writeFile( manifest, JSON.stringify( { rawFile, trim }, null, 2 ) + '\n' );
	console.log( 'Raw recording saved to ' + rawFile );
} catch ( error ) {
	if ( ! ignoreHTTPSErrors && /net::ERR_CERT_/.test( error.message ) ) {
		console.error( 'Chromium could not verify the WordPress HTTPS certificate. Trust the site certificate, or set REEL_IGNORE_HTTPS_ERRORS=1 for your trusted local demo site.' );
		process.exitCode = 1;
	} else {
		throw error;
	}
} finally {
	await browser.close();
}
