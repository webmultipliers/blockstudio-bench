import type { Candidate, CandidateFiles, StudioRecord } from '../../shared/types';
import { imageUrl } from '../api';
import { Pill, verdictBadge } from './badges';
import { RollMicroDiagram } from './RollMicroDiagram';

export type Device = 'desktop' | 'phone';

export function ContactSheetCard( {
	seed,
	candidate,
	files,
	record,
	device,
	dark,
	pickCommand,
	onPreview,
}: {
	seed: number;
	candidate: Candidate;
	files?: CandidateFiles;
	record: StudioRecord;
	device: Device;
	dark: boolean;
	pickCommand?: string;
	onPreview: ( id: string, dark: boolean ) => void;
} ) {
	const badge = verdictBadge( candidate, record );
	const key = ( dark ? `${ device }-dark` : device ) as keyof CandidateFiles[ 'images' ];
	const shot = files?.images[ key ];
	const measured = candidate.measured;
	return (
		<article className={ `flex flex-col overflow-hidden rounded-lg bg-white shadow-sm ring-1 ${ candidate.control ? 'ring-stone-400 ring-dashed' : 'ring-stone-200' }` } aria-label={ `Candidate ${ candidate.id }` }>
			<header className="flex items-center justify-between gap-2 border-b border-stone-100 px-3 py-2">
				<h3 className="font-mono text-sm font-bold">
					{ candidate.id }
					{ candidate.round > 1 && <span className="ml-1 text-xs font-normal text-stone-500">round { candidate.round }</span> }
				</h3>
				<Pill tone={ badge.tone }>{ badge.text }</Pill>
			</header>
			<div className={ `flex items-start justify-center bg-stone-50 ${ device === 'phone' ? 'p-3' : '' }` }>
				{ shot ? (
					<button type="button" className="block cursor-zoom-in" onClick={ () => onPreview( candidate.id, dark ) } disabled={ ! ( dark ? files?.thumbDark : files?.thumb ) } title="Open the page in a sandbox">
						<img src={ imageUrl( seed, shot ) } alt={ `${ candidate.id } at ${ device } width${ dark ? ', dark' : '' }` } className={ device === 'phone' ? 'max-h-80 rounded border border-stone-200' : 'w-full' } loading="lazy" />
					</button>
				) : (
					<div className="flex aspect-[16/10] w-full items-center justify-center p-4 text-center text-sm text-stone-500">
						{ dark ? 'No dark page drawn.' : files?.thumb ? 'Drawn, not rendered yet. Run npm run studio -- render.' : 'No thumb.html: nothing drawn.' }
					</div>
				) }
			</div>
			<div className="flex flex-1 flex-col gap-3 p-3 text-sm">
				<RollMicroDiagram roll={ candidate.roll } kept={ candidate.kept } />
				{ candidate.broke && <p className="text-xs text-amber-900"><strong>Broke:</strong> { candidate.broke }</p> }
				{ candidate.idea && <p className="text-xs text-stone-700"><strong>Idea:</strong> { candidate.idea }</p> }
				<div>
					<p className="mb-1 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">Measured by npm run studio</p>
					<div className="flex flex-wrap gap-1">
						{ ! measured && <Pill tone="stone">not measured</Pill> }
						{ measured && <Pill tone={ measured.result === 'pass' ? 'green' : measured.result === 'unmeasured' ? 'amber' : 'red' }>{ measured.result }</Pill> }
						{ measured?.why.map( ( why ) => (
							<Pill key={ why } tone={ measured.result === 'unmeasured' ? 'amber' : 'red' }>
								{ why }
							</Pill>
						) ) }
					</div>
				</div>
				{ ( candidate.verdict || candidate.group ) && (
					<div className="rounded-md bg-stone-50 p-2 text-xs">
						<p className="font-semibold">
							Critic: { candidate.verdict ?? '—' }
							{ candidate.group && <span className="ml-1 rounded bg-stone-200 px-1.5 py-0.5 font-normal">{ candidate.group }</span> }
						</p>
						{ candidate.reason && <p className="mt-1 text-stone-700">{ candidate.reason }</p> }
					</div>
				) }
				{ candidate.fonts && candidate.fonts.length > 0 && <p className="text-[11px] text-stone-500">Fonts: { candidate.fonts.join( ', ' ) }</p> }
				{ pickCommand && (
					<p className="mt-auto text-[11px] text-stone-600">
						To pick it: <code className="font-mono break-all text-stone-900">{ pickCommand }</code>
					</p>
				) }
			</div>
		</article>
	);
}
