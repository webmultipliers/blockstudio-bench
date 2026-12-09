/**
 * Server-Sent Events, with secrets taken out before anything is sent.
 * Anything that reaches the browser passes through redact(): values of
 * environment variables whose names look like keys, and strings shaped
 * like provider keys.
 */
export interface BenchEvent {
	type: 'log' | 'step' | 'sessions' | 'job' | 'site';
	data: unknown;
}

const KEY_NAME = /(KEY|TOKEN|SECRET|PASSWORD)$/i;
const KEY_SHAPES = [ /sk-(?:ant-)?[A-Za-z0-9_-]{16,}/g, /AIza[0-9A-Za-z_-]{30,}/g, /gh[pousr]_[A-Za-z0-9]{30,}/g, /xox[baprs]-[A-Za-z0-9-]{10,}/g ];

export function makeRedactor( env: NodeJS.ProcessEnv = process.env, extra: string[] = [] ): ( text: string ) => string {
	const values = [ ...extra, ...Object.entries( env ).filter( ( [ name, value ] ) => KEY_NAME.test( name ) && value && value.length >= 8 ).map( ( [ , value ] ) => value as string ) ];
	return ( text ) => {
		let out = text;
		for ( const value of values ) {
			out = out.split( value ).join( '[redacted]' );
		}
		for ( const shape of KEY_SHAPES ) {
			out = out.replace( shape, '[redacted]' );
		}
		return out;
	};
}

export class EventBus {
	private listeners = new Set<( event: string ) => void>();

	constructor( private redact: ( text: string ) => string ) {}

	emit( event: BenchEvent ): void {
		const line = this.redact( JSON.stringify( event ) );
		for ( const listener of this.listeners ) {
			listener( line );
		}
	}

	subscribe( listener: ( event: string ) => void ): () => void {
		this.listeners.add( listener );
		return () => this.listeners.delete( listener );
	}
}
