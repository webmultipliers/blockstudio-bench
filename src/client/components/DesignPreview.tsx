import { previewUrl } from '../api';

export type Device = 'desktop' | 'phone';

/**
 * A design's own page, live, at a real width. The iframe has an empty
 * sandbox and the server adds CSP sandbox: the page shows, but runs no
 * script and cannot reach Bench.
 */
export function DesignPreview( { seed, id, device, version }: { seed: number; id: string; device: Device; version: string } ) {
	const src = `${ previewUrl( seed, id ) }${ previewUrl( seed, id ).includes( '?' ) ? '&' : '?' }v=${ encodeURIComponent( version ) }`;
	if ( device === 'phone' ) {
		return (
			<div className="flex h-full items-start justify-center overflow-auto py-6">
				<div className="rounded-[2.5rem] bg-ink p-3 shadow-2xl">
					<iframe title={ `Design ${ id } on a phone` } sandbox="" src={ src } className="h-[780px] w-[390px] rounded-[1.9rem] bg-white" />
				</div>
			</div>
		);
	}
	return (
		<div className="flex h-full flex-col overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/10">
			<div className="flex items-center gap-1.5 border-b border-black/5 bg-stone-50 px-3 py-2">
				<span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
				<span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
				<span className="h-2.5 w-2.5 rounded-full bg-stone-300" />
			</div>
			<iframe title={ `Design ${ id } on a desktop` } sandbox="" src={ src } className="w-full flex-1 bg-white" />
		</div>
	);
}

export function DeviceToggle( { device, onChange }: { device: Device; onChange: ( d: Device ) => void } ) {
	return (
		<div className="inline-flex rounded-lg bg-black/5 p-0.5 text-sm" role="group" aria-label="Device">
			{ ( [ [ 'desktop', 'Desktop' ], [ 'phone', 'Phone' ] ] as const ).map( ( [ id, label ] ) => (
				<button key={ id } type="button" aria-pressed={ device === id } onClick={ () => onChange( id ) } className="rounded-md px-3 py-1 font-medium text-stone-600 aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-sm">
					{ label }
				</button>
			) ) }
		</div>
	);
}
