import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs( {
	options: {
		hook: { type: 'string', default: 'Still updating WooCommerce product costs one by one?' },
		cta: { type: 'string', default: 'Comment COGS to get the link in your DM. Thank you' },
		'no-captions': { type: 'boolean' },
		'no-voiceover': { type: 'boolean' },
		voiceover: { type: 'string' },
		input: { type: 'string' },
		trim: { type: 'string' },
		'crop-viewport': { type: 'boolean' },
		'cut-wait': { type: 'string' },
	},
} );
if ( values.voiceover && values[ 'no-voiceover' ] ) {
	throw new Error( 'Choose either --voiceover or --no-voiceover.' );
}
const latest = values.input ? { rawFile: values.input, trim: 0 } :
	JSON.parse( await readFile( './recordings/raw/latest.json', 'utf8' ).catch( ( error ) => {
		if ( error.code === 'ENOENT' ) {
			console.error( 'No completed recording found. Run npm run record-reel successfully first, or pass --input with an existing video.' );
			process.exit( 1 );
		}
		throw error;
	} ) );
const input = resolve( latest.rawFile );
const output = resolve( './recordings/bulk-cogs-trial-reel-v1.mp4' );
const trim = Number( values.trim ?? latest.trim );
if ( ! Number.isFinite( trim ) || trim < 0 || input === output ) {
	throw new Error( 'Provide a nonnegative trim in seconds and a separate input video.' );
}

function run( command, args, options ) {
	const result = spawnSync( command, args, { encoding: 'utf8', ...options } );
	if ( result.error?.code === 'ENOENT' ) {
		throw new Error( `Cannot find "${ command }". Put ffmpeg and ffprobe on PATH or set FFMPEG and FFPROBE to absolute executable paths in .env.`, { cause: result.error } );
	}
	if ( result.error ) {
		throw result.error;
	}
	if ( result.status !== 0 ) {
		throw new Error( result.stderr?.trim() || command + ' exited with status ' + result.status );
	}
	return result.stdout;
}

function assTime( seconds ) {
	const ticks = Math.floor( seconds * 100 + 1e-6 );
	return [ Math.floor( ticks / 360000 ), Math.floor( ticks / 6000 ) % 60, Math.floor( ticks / 100 ) % 60 ]
		.map( ( part, index ) => index ? String( part ).padStart( 2, '0' ) : String( part ) )
		.join( ':' ) + '.' + String( ticks % 100 ).padStart( 2, '0' );
}

function caption( value, start, end, centerY ) {
	const clean = value.replace( /[{}\\]/g, ( character ) => ( { '{': '｛', '}': '｝', '\\': '＼' } )[ character ] ).trim();
	const length = [ ...clean ].length;
	if ( ! length || length > 140 ) {
		throw new Error( 'Captions must contain between 1 and 140 characters.' );
	}
	const longest = Math.max( ...clean.split( /\s+/ ).map( ( word ) => [ ...word ].length ) );
	const fontSize = Math.min( 52, Math.floor( 3900 / length ), Math.floor( 810 / longest ) );
	const prefix = ',' + assTime( start ) + ',' + assTime( end );
	const top = centerY - 105;
	// ASS vector drawing gives both captions identical rounded corners.
	const shape = 'm 28 0 l 872 0 b 888 0 900 12 900 28 l 900 182 b 900 198 888 210 872 210 l 28 210 b 12 210 0 198 0 182 l 0 28 b 0 12 12 0 28 0';
	return [
		`Dialogue: 0${ prefix },Pill,,0,0,0,,{\\an7\\pos(90,${ top })\\p1}${ shape }`,
		`Dialogue: 1${ prefix },Text,,0,0,0,,{\\pos(540,${ centerY })\\fs${ fontSize }}${ clean.replace( /\s+/g, ' ' ) }`,
	].join( '\n' );
}

const captureSeconds = Number( run( process.env.FFPROBE || 'ffprobe', [
	'-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', input,
] ).trim() ) - trim;
const wait = values[ 'cut-wait' ];
const [ waitStart, waitEnd ] = wait ? wait.split( ',' ).map( Number ) : [ 0, 0 ];
if ( wait !== undefined && ( ! /^\d+(\.\d+)?,\d+(\.\d+)?$/.test( wait ) ||
	waitStart >= waitEnd || waitEnd >= captureSeconds ) ) {
	throw new Error( 'Use --cut-wait START,END in seconds after trimming, within the capture.' );
}
const seconds = captureSeconds - ( waitEnd - waitStart );
if ( ! Number.isFinite( seconds ) || seconds <= 0 || ( ! values[ 'no-captions' ] && seconds < 7 ) ) {
	throw new Error( 'The input after trimming must be playable and at least 7 seconds long for two captions.' );
}

const work = await mkdtemp( join( tmpdir(), 'bulk-cogs-reel-' ) );
try {
	const audioArgs = [];
	const audioOutput = [ '-an' ];
	if ( ! values[ 'no-voiceover' ] ) {
		const configuredVoiceover = values.voiceover || process.env.REEL_VOICEOVER;
		const voiceover = configuredVoiceover ? resolve( configuredVoiceover ) : join( work, 'voiceover.mp3' );
		if ( voiceover === output ) {
			throw new Error( 'Provide a voiceover file separate from the output video.' );
		}
		if ( ! configuredVoiceover ) {
			const narration = 'Still updating WooCommerce product costs one by one? Select your products, enter the new cost, and preview the changes. Apply them in bulk, with rollback available. Comment COGS to get the link in your DM. Thank you.';
			try {
				run( process.env.EDGE_TTS || 'edge-tts', [
					'--voice', 'en-IN-NeerjaNeural', '--rate=+8%', '--text', narration, '--write-media', voiceover,
				] );
			} catch ( error ) {
				throw new Error( 'Voiceover generation failed. Install edge-tts and check your internet connection, supply --voiceover with an audio file, or use --no-voiceover for a silent export.', { cause: error } );
			}
		}
		const audioSeconds = Number( run( process.env.FFPROBE || 'ffprobe', [
			'-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=duration', '-of', 'default=nw=1:nk=1', voiceover,
		] ).trim() );
		if ( ! Number.isFinite( audioSeconds ) || audioSeconds <= 0 ) {
			throw new Error( 'The voiceover must contain a playable audio stream with a known duration.' );
		}
		const tempo = Math.max( 0.85, audioSeconds / ( seconds * 0.98 ) );
		audioArgs.push( '-i', voiceover );
		audioOutput.splice( 0, 1, '-map', '1:a:0', '-af',
			`atempo=${ tempo },loudnorm=I=-16:TP=-1.5:LRA=7:dual_mono=true,apad`,
			'-ac', '2', '-ar', '48000', '-c:a', 'aac', '-b:a', '128k', '-shortest' );
	}
	const filters = [ 'scale=1080:1920:force_original_aspect_ratio=decrease', 'pad=1080:1920:(ow-iw)/2:(oh-ih)/2', 'setsar=1', 'fps=30' ];
	if ( values[ 'crop-viewport' ] ) {
		filters.unshift( 'crop=540:960:0:0' );
	}
	if ( wait ) {
		filters.push( `select='lt(t,${ waitStart })+gte(t,${ waitEnd })'`, 'setpts=N/(30*TB)' );
	}
	if ( ! values[ 'no-captions' ] ) {
		await writeFile( join( work, 'captions.ass' ), `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Text,DejaVu Sans,52,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,135,135,0,1
Style: Pill,DejaVu Sans,52,&H4017110D,&H4017110D,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ caption( values.hook, 0, 3.5, 260 ) }
${ caption( values.cta, seconds - 3.5, seconds + 0.04, 1420 ) }
` );
		filters.push( 'ass=captions.ass' );
	}
	run( process.env.FFMPEG || 'ffmpeg', [
		'-hide_banner', '-loglevel', 'error', '-y', '-ss', String( trim ), '-i', input,
		...audioArgs, '-map', '0:v:0', ...audioOutput, '-vf', filters.join( ',' ), '-c:v', 'libx264',
		'-pix_fmt', 'yuv420p', '-movflags', '+faststart', output,
	], { cwd: work } );
} finally {
	await rm( work, { recursive: true, force: true } );
}
console.log( `Exported ${ seconds.toFixed( 1 ) }s to ${ output }` );
if ( seconds < 18 || seconds > 22 ) {
	console.warn( 'Recording is outside the 18–22 second target.' );
}
