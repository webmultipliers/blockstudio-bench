import type { SiteDetail } from '../../shared/types';
import { CopyBlock, StepHeader } from '../components/ui';
import { startPrompt } from '../prompts';

const Num = ( { n }: { n: number } ) => <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{ n }</span>;

/**
 * Step 1, left: it happens in the chat panel in VS Code, not here. This
 * says how, then waits for the run Claude starts and opens it.
 */
export function StartPanel( { site }: { site: SiteDetail } ) {
	const started = site.sessions.some( ( s ) => ! s.error );
	return (
		<div>
			<StepHeader n={ 1 } title={ `Tell Claude about ${ site.name }` }>
				<p>You talk to Claude in VS Code's chat panel. It asks about the business, writes the brief with you, then starts drawing. Bench follows along and opens the designs as they land.</p>
			</StepHeader>
			<ol className="space-y-5">
				<li className="flex gap-3">
					<Num n={ 1 } />
					<div className="min-w-0">
						<p className="text-sm font-semibold">Open a new chat in the Claude panel</p>
						<p className="mt-0.5 text-sm text-stone-600">
							The Claude icon (the orange spark) at the top right of VS Code, or <kbd className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-xs">Cmd</kbd> <kbd className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-xs">Esc</kbd>.
						</p>
					</div>
				</li>
				<li className="flex gap-3">
					<Num n={ 2 } />
					<div className="min-w-0 flex-1">
						<p className="text-sm font-semibold">Send this as your first message</p>
						<div className="mt-2">
							<CopyBlock text={ startPrompt( site ) } label="Paste into the chat" />
						</div>
					</div>
				</li>
				<li className="flex gap-3">
					<Num n={ 3 } />
					<div className="min-w-0">
						<p className="text-sm font-semibold">Answer its questions</p>
						<p className="mt-0.5 text-sm text-stone-600">What the business is and who it's for, the headline, what visitors should do, the real facts (services, area, hours) and how it should sound. Claude never invents facts, and shows you the brief before it starts.</p>
					</div>
				</li>
				<li className="flex gap-3">
					<Num n={ 4 } />
					<div className="min-w-0">
						<p className="text-sm font-semibold">Allow the commands it asks to run</p>
						<p className="mt-0.5 text-sm text-stone-600">They set up the designs, take screenshots and check them, all inside this site's folder.</p>
					</div>
				</li>
			</ol>
			{ ! started && (
				<div className="mt-6 flex items-center gap-3 rounded-xl bg-white px-4 py-3 text-sm text-stone-600 ring-1 ring-black/5">
					<span className="relative flex h-2.5 w-2.5 shrink-0">
						<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
						<span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
					</span>
					Waiting for Claude to start drawing. The designs open here by themselves.
				</div>
			) }
		</div>
	);
}

/** Step 1, right: where the designs will land, or the rounds already drawn. */
export function StartCanvas( { site, onOpen }: { site: SiteDetail; onOpen: ( seed: number ) => void } ) {
	const runs = site.sessions;
	if ( ! runs.length ) {
		return (
			<div className="mx-auto max-w-4xl">
				<p className="mb-5 text-center text-sm text-stone-500">Claude draws four different first screens and an obvious one to compare them with. They appear here as they're drawn.</p>
				<div className="grid gap-5 sm:grid-cols-2">
					{ [ 1, 2, 3, 4 ].map( ( n ) => (
						<div key={ n } className="overflow-hidden rounded-2xl bg-white/60 ring-1 ring-black/5">
							<div className="aspect-video bg-gradient-to-br from-stone-100 to-stone-200/70" />
							<div className="px-4 py-3 text-sm font-semibold text-stone-400">Design { n }</div>
						</div>
					) ) }
				</div>
			</div>
		);
	}
	return (
		<div className="mx-auto max-w-4xl">
			<h2 className="text-sm font-semibold text-stone-500">Designs drawn for { site.name }</h2>
			<ul className="mt-3 grid gap-4 sm:grid-cols-2">
				{ runs.map( ( s, i ) => (
					<li key={ s.seed }>
						<button type="button" disabled={ Boolean( s.error ) } onClick={ () => onOpen( s.seed ) } className="w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-50">
							<span className="flex items-center justify-between font-semibold">
								{ i === 0 ? 'Latest designs' : 'Earlier designs' }
								<span className="text-sm font-medium text-accent">Open →</span>
							</span>
							<span className="mt-1 block text-sm text-stone-500">{ s.error ? "Can't be read by this Bench" : `${ s.picked ? 'One chosen' : s.measured ? 'Ready to choose' : 'Claude is drawing' } · ${ new Date( s.modified ).toLocaleString( undefined, { dateStyle: 'medium', timeStyle: 'short' } ) }` }</span>
						</button>
					</li>
				) ) }
			</ul>
		</div>
	);
}
