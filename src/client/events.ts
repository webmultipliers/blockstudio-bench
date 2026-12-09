import { useEffect, useRef, useState } from 'react';
import { eventsUrl } from './api';

/**
 * The server's event stream: log lines for the terminal, and a nudge to
 * reload when a site's setup moves or a run's folder changes.
 */
export function useBenchEvents( onChange: ( seed: number | null ) => void ) {
	const [ lines, setLines ] = useState<string[]>( [] );
	const changed = useRef( onChange );
	changed.current = onChange;
	useEffect( () => {
		const source = new EventSource( eventsUrl() );
		source.onmessage = ( event ) => {
			let parsed: { type: string; data: unknown };
			try {
				parsed = JSON.parse( event.data ) as { type: string; data: unknown };
			} catch {
				return;
			}
			const time = new Date().toLocaleTimeString();
			if ( parsed.type === 'log' ) {
				setLines( ( all ) => [ ...all.slice( -999 ), `${ time } ${ String( parsed.data ) }` ] );
			} else if ( parsed.type === 'site' || parsed.type === 'preview' ) {
				changed.current( null );
			} else if ( parsed.type === 'sessions' ) {
				changed.current( ( parsed.data as { seed?: number } ).seed ?? null );
			}
		};
		return () => source.close();
	}, [] );
	return { lines };
}
