import { useEffect, useRef, useState } from 'react';

/**
 * What Bench has run (setup, the pick, Cove, the zip), redacted by the
 * server. A small button in the header with a dot when something new
 * arrived; the log opens as a panel under it, never over the page's buttons.
 */
export function Activity( { lines }: { lines: string[] } ) {
	const [ open, setOpen ] = useState( false );
	const [ seen, setSeen ] = useState( lines.length );
	const end = useRef<HTMLPreElement>( null );
	useEffect( () => {
		if ( open ) {
			setSeen( lines.length );
			end.current?.scrollTo( { top: end.current.scrollHeight } );
		}
	}, [ lines, open ] );
	const fresh = lines.length > seen;
	return (
		<div className="relative">
			<button type="button" aria-expanded={ open } onClick={ () => setOpen( ! open ) } className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-stone-600 hover:bg-black/5 aria-expanded:bg-black/5">
				<span className={ `h-2 w-2 rounded-full ${ fresh ? 'animate-pulse bg-emerald-500' : 'bg-stone-300' }` } />
				Activity
			</button>
			{ open && (
				<div className="absolute top-full right-0 z-30 mt-2 w-[36rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl bg-stone-900 text-xs text-stone-200 shadow-2xl ring-1 ring-black/20">
					<div className="flex items-center justify-between border-b border-stone-700 px-3 py-2 text-stone-400">
						<span>What Bench has run</span>
						<button type="button" className="rounded px-1.5 hover:bg-white/10" onClick={ () => setOpen( false ) } aria-label="Close">
							✕
						</button>
					</div>
					<pre ref={ end } className="max-h-96 overflow-auto px-3 py-2 font-mono whitespace-pre-wrap">
						{ lines.join( '\n' ) || 'Nothing yet. Setup, picks, Cove and zips show here.' }
					</pre>
				</div>
			) }
		</div>
	);
}
