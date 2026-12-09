import { useState } from 'react';
import type { StudioDetail } from '../../shared/types';
import { download } from '../api';
import { ContactSheetCard, type Device } from '../components/ContactSheetCard';
import { PreviewModal } from '../components/PreviewModal';

export function BlindStudio( { detail }: { detail: StudioDetail } ) {
	const { record, summary, files } = detail;
	const [ device, setDevice ] = useState<Device>( 'desktop' );
	const [ dark, setDark ] = useState( false );
	const [ tab, setTab ] = useState<'sheet' | 'critic' | 'raw'>( 'sheet' );
	const [ preview, setPreview ] = useState<{ id: string; dark: boolean } | null>( null );
	const [ exporting, setExporting ] = useState<string | null>( null );
	const hasDark = files.some( ( f ) => f.images[ 'desktop-dark' ] || f.images[ 'phone-dark' ] );
	const failed = record.candidates.filter( ( c ) => c.measured && [ 'fail', 'missing' ].includes( c.measured.result ) );
	const pick = ( id: string ) => detail.commands.find( ( c ) => c.label === `Owner picks ${ id }` )?.command;
	const ordered = [ ...record.candidates.filter( ( c ) => ! c.control ), ...record.candidates.filter( ( c ) => c.control ) ];

	const tabButton = ( id: typeof tab, label: string ) => (
		<button type="button" role="tab" aria-selected={ tab === id } onClick={ () => setTab( id ) } className="rounded-md px-3 py-1.5 text-sm aria-selected:bg-white aria-selected:shadow-sm">
			{ label }
		</button>
	);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-3">
				<div role="tablist" className="flex rounded-lg bg-stone-200 p-0.5">
					{ tabButton( 'sheet', 'Contact sheet' ) }
					{ tabButton( 'critic', 'Critic rubric & record' ) }
					{ tabButton( 'raw', 'studio.json' ) }
				</div>
				{ tab === 'sheet' && (
					<div className="flex rounded-lg bg-stone-200 p-0.5" role="group" aria-label="Device">
						{ ( [ [ 'desktop', 'Desktop Chrome' ], [ 'phone', 'Pixel 7' ] ] as const ).map( ( [ id, label ] ) => (
							<button key={ id } type="button" aria-pressed={ device === id } onClick={ () => setDevice( id ) } className="rounded-md px-3 py-1.5 text-sm aria-pressed:bg-white aria-pressed:shadow-sm">
								{ label }
							</button>
						) ) }
					</div>
				) }
				{ tab === 'sheet' && hasDark && (
					<label className="flex items-center gap-1.5 text-sm">
						<input type="checkbox" checked={ dark } onChange={ ( e ) => setDark( e.target.checked ) } /> Dark
					</label>
				) }
				<div className="ml-auto flex items-center gap-2">
					{ failed.length > 0 && (
						<button type="button" disabled className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-500" title="Re-running candidates comes with the orchestrator in Milestone 2">
							↻ Retry failed only ({ failed.map( ( c ) => c.id ).join( ', ' ) }) · Milestone 2
						</button>
					) }
					{ summary.source === 'studio' && (
						<button
							type="button"
							className="rounded-md bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-60"
							disabled={ exporting === '…' }
							onClick={ () => {
								setExporting( '…' );
								download( `/api/studio/${ record.seed }/export`, `studio-pack-${ record.seed }.zip` ).then(
									() => setExporting( null ),
									( error: Error ) => setExporting( error.message )
								);
							} }
						>
							{ exporting === '…' ? 'Packing…' : 'Export Studio Pack (.zip)' }
						</button>
					) }
				</div>
			</div>
			{ exporting && exporting !== '…' && <p className="text-sm text-rose-800">{ exporting }</p> }
			{ summary.source === 'kept' && <p className="rounded-md bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">This is the record the theme kept in docs/design/studio.json after the pick. The pictures live in the studio folder it came from; start Bench with --studio pointing at it to see them.</p> }

			{ tab === 'sheet' && (
				<div className={ `grid gap-4 ${ device === 'phone' ? 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5' : 'md:grid-cols-2 xl:grid-cols-3' }` }>
					{ ordered.map( ( c ) => (
						<ContactSheetCard
							key={ c.id }
							seed={ record.seed }
							candidate={ c }
							files={ files.find( ( f ) => f.id === c.id ) }
							record={ record }
							device={ device }
							dark={ dark }
							pickCommand={ pick( c.id ) }
							onPreview={ ( id, d ) => setPreview( { id, dark: d } ) }
						/>
					) ) }
				</div>
			) }

			{ tab === 'critic' && (
				<section className="space-y-4 rounded-lg bg-white p-4 text-sm shadow-sm ring-1 ring-stone-200">
					<div>
						<h2 className="font-semibold">Rubric (the critic's PROMPT.md, theme 0.11)</h2>
						<ol className="mt-2 list-decimal space-y-1 pl-5 text-stone-700">
							<li>Group the candidates by how the first screen is laid out: headline position, image and its room, use of colour, type size.</li>
							<li>Cut any candidate that could be mistaken for the control at a glance.</li>
							<li>Cut any that is different but weak: hard to read, confused, careless.</li>
							<li>Of those left, choose the two furthest apart on at least two of: headline position, use of colour, type scale, what the image is made of.</li>
						</ol>
						<p className="mt-2 text-xs text-stone-500">The critic sees only the desktop and phone pictures of candidates that passed measurement, and the control's.</p>
					</div>
					<div>
						<h2 className="font-semibold">Record</h2>
						{ record.critic ? (
							<>
								<p className="mt-1">
									Picked: <strong className="font-mono">{ record.critic.picked.join( ', ' ) || 'none' }</strong>
									{ record.critic.picked.length < 2 && <span className="ml-2 text-amber-800">Fewer than two: the theme says to draw another round (composer design -- --more).</span> }
								</p>
								{ record.critic.apart && <p className="mt-1 text-stone-700">{ record.critic.apart }</p> }
								<table className="mt-3 w-full text-left text-xs">
									<thead className="text-stone-500">
										<tr>
											<th className="py-1 pr-3">id</th>
											<th className="py-1 pr-3">verdict</th>
											<th className="py-1 pr-3">group</th>
											<th className="py-1">reason</th>
										</tr>
									</thead>
									<tbody>
										{ record.candidates
											.filter( ( c ) => c.verdict )
											.map( ( c ) => (
												<tr key={ c.id } className="border-t border-stone-100 align-top">
													<td className="py-1 pr-3 font-mono">{ c.id }</td>
													<td className="py-1 pr-3">{ c.verdict }</td>
													<td className="py-1 pr-3">{ c.group }</td>
													<td className="py-1">{ c.reason }</td>
												</tr>
											) ) }
									</tbody>
								</table>
							</>
						) : (
							<p className="mt-1 text-stone-600">Unjudged. No verdict has been merged: the critic has not written critic/verdict.json, or render has not run since. You can still pick by hand from the contact sheet.</p>
						) }
					</div>
					{ detail.verdict != null && (
						<details>
							<summary className="cursor-pointer text-stone-600">critic/verdict.json as written</summary>
							<pre className="mt-2 overflow-auto rounded bg-stone-50 p-3 font-mono text-xs">{ JSON.stringify( detail.verdict, null, 2 ) }</pre>
						</details>
					) }
				</section>
			) }

			{ tab === 'raw' && <pre className="overflow-auto rounded-lg bg-white p-4 font-mono text-xs shadow-sm ring-1 ring-stone-200">{ JSON.stringify( record, null, 2 ) }</pre> }

			{ preview && <PreviewModal seed={ record.seed } id={ preview.id } dark={ preview.dark } onClose={ () => setPreview( null ) } /> }
		</div>
	);
}
