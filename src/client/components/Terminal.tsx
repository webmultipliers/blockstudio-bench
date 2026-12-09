import { useEffect, useState } from 'react';
import { eventsUrl } from '../api';

/** The redacted event stream from the server, newest last. */
export function Terminal() {
	const [ open, setOpen ] = useState( false );
	const [ lines, setLines ] = useState<string[]>( [] );
	useEffect( () => {
		const source = new EventSource( eventsUrl() );
		source.onmessage = ( event ) => {
			try {
				const parsed = JSON.parse( event.data ) as { type: string; data: unknown };
				setLines( ( all ) => [ ...all.slice( -499 ), `${ new Date().toLocaleTimeString() } ${ typeof parsed.data === 'string' ? parsed.data : JSON.stringify( parsed.data ) }` ] );
			} catch {
				// A heartbeat or a line we do not read.
			}
		};
		return () => source.close();
	}, [] );
	return (
		<div className="fixed right-4 bottom-4 left-4 z-10 rounded-lg bg-stone-900 text-xs text-stone-200 shadow-lg md:left-auto md:w-[36rem]">
			<button type="button" className="flex w-full items-center justify-between px-3 py-2" aria-expanded={ open } onClick={ () => setOpen( ! open ) }>
				<span className="font-mono">Terminal · { lines.length } line{ lines.length === 1 ? '' : 's' }</span>
				<span>{ open ? '▾' : '▴' }</span>
			</button>
			{ open && <pre className="max-h-64 overflow-auto border-t border-stone-700 px-3 py-2 font-mono whitespace-pre-wrap">{ lines.join( '\n' ) || 'Nothing yet.' }</pre> }
		</div>
	);
}
