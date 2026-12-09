import { useState } from 'react';
import type { ProjectReport } from '../../shared/types';
import { postJson } from '../api';
import { Button, Card } from '../components/ui';

interface Ref {
	id: string;
	url: string;
	offers: string;
	take: string;
	leave: string;
}

const EXAMPLE = `# Business name

What the business is and who it is for, in two or three sentences.

Headline: the one line a visitor should read first.
Main action: what you want a visitor to do (call, book, order…).

Facts: services, area served, hours, anything true the site can say.
Voice: how it should sound.`;

export function StepBrief( { report, onRolled }: { report: ProjectReport; onRolled: ( seed: number ) => void } ) {
	const [ brief, setBrief ] = useState( '' );
	const [ refs, setRefs ] = useState<Ref[]>( [] );
	const [ more, setMore ] = useState( false );
	const [ seed, setSeed ] = useState( '' );
	const [ refine, setRefine ] = useState( 1 );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState<string | null>( null );
	const canRun = Boolean( report.agent ) && report.ready;
	const input = 'w-full rounded-lg border-0 bg-white px-3 py-2 text-sm ring-1 ring-black/10 focus:ring-2 focus:ring-accent focus:outline-none';

	const submit = async ( event: React.FormEvent ) => {
		event.preventDefault();
		setBusy( true );
		setError( null );
		try {
			const done = await postJson<{ seed: number }>( '/api/studio/roll', { brief, seed: seed || undefined, references: refs.filter( ( r ) => r.url.trim() ), run: true, refine } );
			onRolled( done.seed );
		} catch ( e ) {
			setError( ( e as Error ).message );
			setBusy( false );
		}
	};

	return (
		<form onSubmit={ submit }>
			<div className="mb-8 text-center">
				<h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">What site are you designing?</h1>
				<p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-stone-600">
					Describe the business. Claude draws four very different first screens for it, each from a different random layout so you don't get the same page four times, plus the obvious page to compare against. Then you choose, ask for changes, and hand it to Claude Code to build.
				</p>
			</div>
			<Card className="p-6">
				<label htmlFor="brief" className="text-sm font-semibold">
					The brief
				</label>
				<p className="mt-0.5 text-sm text-stone-500">Use the real name, headline and facts. The designers see only this, so anything you leave out they cannot use, and they are told never to invent facts.</p>
				<textarea id="brief" required minLength={ 20 } rows={ 12 } value={ brief } onChange={ ( e ) => setBrief( e.target.value ) } className={ `${ input } mt-3 font-mono leading-relaxed` } placeholder={ EXAMPLE } />

				<button type="button" className="mt-4 text-sm font-medium text-accent" aria-expanded={ more } onClick={ () => setMore( ! more ) }>
					{ more ? '▾' : '▸' } Optional: reference sites and settings
				</button>
				{ more && (
					<div className="mt-3 space-y-4 rounded-xl bg-paper p-4">
						<div>
							<p className="text-sm font-semibold">Reference sites</p>
							<p className="text-sm text-stone-500">Pages worth learning from (at most two from the same trade). Each designer gets a screenshot, with what to take from it and what to leave.</p>
							{ refs.map( ( r, i ) => (
								<div key={ i } className="mt-2 grid gap-2 sm:grid-cols-4">
									<input aria-label="URL" type="url" placeholder="https://…" value={ r.url } onChange={ ( e ) => setRefs( refs.map( ( x, j ) => ( j === i ? { ...x, url: e.target.value } : x ) ) ) } className={ `${ input } sm:col-span-4` } />
									{ ( [ [ 'offers', 'What it does well' ], [ 'take', 'Take this' ], [ 'leave', 'Leave this' ] ] as const ).map( ( [ k, label ] ) => (
										<input key={ k } aria-label={ label } placeholder={ label } value={ r[ k ] } onChange={ ( e ) => setRefs( refs.map( ( x, j ) => ( j === i ? { ...x, [ k ]: e.target.value } : x ) ) ) } className={ input } />
									) ) }
									<Button tone="ghost" onClick={ () => setRefs( refs.filter( ( _, j ) => j !== i ) ) }>
										Remove
									</Button>
								</div>
							) ) }
							{ refs.length < 10 && (
								<Button tone="secondary" className="mt-2" onClick={ () => setRefs( [ ...refs, { id: `r${ refs.length + 1 }`, url: '', offers: '', take: '', leave: '' } ] ) }>
									+ Add a reference
								</Button>
							) }
						</div>
						<div className="flex flex-wrap gap-6 text-sm">
							<label>
								<span className="block font-semibold">Polish rounds</span>
								<span className="block text-stone-500">How many times the chosen designs look at their own screenshot and improve.</span>
								<select value={ refine } onChange={ ( e ) => setRefine( Number( e.target.value ) ) } className={ `${ input } mt-1 w-40` }>
									<option value={ 0 }>None</option>
									<option value={ 1 }>One (default)</option>
									<option value={ 2 }>Two</option>
								</select>
							</label>
							<label>
								<span className="block font-semibold">Seed</span>
								<span className="block text-stone-500">Repeats an earlier random draw. Leave empty.</span>
								<input inputMode="numeric" pattern="\d*" placeholder="random" value={ seed } onChange={ ( e ) => setSeed( e.target.value ) } className={ `${ input } mt-1 w-40 font-mono` } />
							</label>
						</div>
					</div>
				) }

				<div className="mt-6 flex items-center justify-between gap-4 border-t border-black/5 pt-5">
					<p className="text-sm text-stone-500">{ canRun ? <>Drawn by <span className="font-medium text-ink">{ report.agent!.kind === 'claude' ? 'Claude Code' : report.agent!.kind === 'codex' ? 'Codex' : report.agent!.display.split( /[\/\s]/ ).filter( Boolean ).pop() }</span> on this computer, one separate process per design.</> : 'Finish the setup above first.' }</p>
					<Button type="submit" disabled={ busy || ! canRun }>
						{ busy ? 'Starting…' : 'Draw first screens →' }
					</Button>
				</div>
				{ error && (
					<p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
						{ error }
					</p>
				) }
			</Card>
		</form>
	);
}
