import { useEffect, useRef, useState } from 'react';

/** The redacted event stream from the server, newest last. Opens by itself when a job starts. */
export function Terminal( { lines, busy }: { lines: string[]; busy: boolean } ) {
	const [ open, setOpen ] = useState( false );
	const end = useRef<HTMLPreElement>( null );
	useEffect( () => {
		end.current?.scrollTo( { top: end.current.scrollHeight } );
	}, [ lines, open ] );
	return (
		<div className="fixed right-4 bottom-4 left-4 md:left-auto z-10 rounded-lg bg-stone-900 text-xs text-stone-200 shadow-lg md:left-auto md:w-[40rem]">
			<button type="button" className="flex w-full items-center justify-between px-3 py-2" aria-expanded={ open } onClick={ () => setOpen( ! open ) }>
				<span className="font-mono">
					{ busy && <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> }
					{ open ? 'Hide' : 'Show' } what Bench is running
				</span>
				<span>{ open ? '▾' : '▴' }</span>
			</button>
			{ open && (
				<pre ref={ end } className="max-h-80 overflow-auto border-t border-stone-700 px-3 py-2 font-mono whitespace-pre-wrap">
					{ lines.join( '\n' ) || 'Nothing yet.' }
				</pre>
			) }
		</div>
	);
}
