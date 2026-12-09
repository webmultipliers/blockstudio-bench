import { useEffect, useRef, useState } from 'react';
import { eventsUrl } from './api';

export interface StepEvent {
	seed: number;
	step: string;
	command?: string;
}

/**
 * The server's event stream: log lines for the terminal, the step each
 * seed is on, and a nudge to reload when a job starts, ends or writes.
 */
export function useBenchEvents( onChange: ( seed: number | null ) => void ) {
	const [ lines, setLines ] = useState<string[]>( [] );
	const [ steps, setSteps ] = useState<Record<number, StepEvent>>( {} );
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
			} else if ( parsed.type === 'step' ) {
				const step = parsed.data as StepEvent;
				setSteps( ( all ) => ( { ...all, [ step.seed ]: step } ) );
				setLines( ( all ) => [ ...all.slice( -999 ), `${ time } [${ step.seed }] ▸ ${ step.step }${ step.command ? `: ${ step.command }` : '' }` ] );
				changed.current( step.seed );
			} else if ( parsed.type === 'job' ) {
				const job = parsed.data as { seed: number; running: boolean };
				if ( ! job.running ) {
					setSteps( ( all ) => {
						const next = { ...all };
						delete next[ job.seed ];
						return next;
					} );
				}
				changed.current( job.seed );
			} else if ( parsed.type === 'site' ) {
				changed.current( null );
			} else if ( parsed.type === 'sessions' ) {
				changed.current( ( parsed.data as { seed?: number } ).seed ?? null );
			}
		};
		return () => source.close();
	}, [] );
	return { lines, steps };
}
