import { useState } from 'react';
import type { SiteDetail } from '../../shared/types';
import { postJson } from '../api';
import { Button, Card } from '../components/ui';

interface Ref {
	id: string;
	url: string;
	offers: string;
	take: string;
	leave: string;
}

const example = ( name: string ) => `# ${ name }

What the business is and who it is for, in two or three sentences.

Headline: the one line a visitor should read first.
Main action: what you want a visitor to do (call, book, order…).

Facts: services, area served, hours, anything true the site can say.
Voice: how it should sound.`;

export function StepBrief( { site, onRolled }: { site: SiteDetail; onRolled: ( seed: number ) => void } ) {
	const [ brief, setBrief ] = useState( '' );
	const [ refs, setRefs ] = useState<Ref[]>( [] );
	const [ more, setMore ] = useState( false );
	const [ seed, setSeed ] = useState( '' );
	const [ busy, setBusy ] = useState( false );
	const [ error, setError ] = useState<string | null>( null );
	const canRun = site.ready;
	const input = 'w-full rounded-lg border-0 bg-white px-3 py-2 text-sm ring-1 ring-black/10 focus:ring-2 focus:ring-accent focus:outline-none';

	const submit = async ( event: React.FormEvent ) => {
		event.preventDefault();
		setBusy( true );
		setError( null );
		try {
			const done = await postJson<{ seed: number }>( '/api/studio/roll', { site: site.slug, brief, seed: seed || undefined, references: refs.filter( ( r ) => r.url.trim() ), run: false } );
			onRolled( done.seed );
		} catch ( e ) {
			setError( ( e as Error ).message );
			setBusy( false );
		}
	};

	return (
		<form onSubmit={ submit }>
			<div className="mb-8">
				<p className="text-xs font-semibold tracking-widest text-accent uppercase">Step 1 of 4</p>
				<h1 className="mt-1 text-3xl font-semibold tracking-tight">Describe { site.name }</h1>
				<p className="mt-3 max-w-xl text-[15px] leading-relaxed text-stone-600">
					Write what the business is. Bench then sets up four very different random starting points and a baseline, and gives you one prompt to paste into Claude in VS Code, which draws them. You watch them appear here, choose, and hand the choice to Claude to build.
				</p>
			</div>
			<Card className="p-6">
				<label htmlFor="brief" className="text-sm font-semibold">
					The brief
				</label>
				<p className="mt-0.5 text-sm text-stone-500">Use the real name, headline and facts. The designers see only this, so anything you leave out they cannot use, and they are told never to invent facts.</p>
				<textarea id="brief" required minLength={ 20 } rows={ 12 } value={ brief } onChange={ ( e ) => setBrief( e.target.value ) } className={ `${ input } mt-3 font-mono leading-relaxed` } placeholder={ example( site.name ) } />

				<button type="button" className="mt-4 text-sm font-medium text-accent" aria-expanded={ more } onClick={ () => setMore( ! more ) }>
					{ more ? '▾' : '▸' } Optional: reference sites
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
								<span className="block font-semibold">Seed</span>
								<span className="block text-stone-500">Repeats an earlier random draw. Leave empty.</span>
								<input inputMode="numeric" pattern="\d*" placeholder="random" value={ seed } onChange={ ( e ) => setSeed( e.target.value ) } className={ `${ input } mt-1 w-40 font-mono` } />
							</label>
						</div>
					</div>
				) }

				<div className="mt-6 flex items-center justify-between gap-4 border-t border-black/5 pt-5">
					<p className="text-sm text-stone-500">{ canRun ? 'Saved in the site folder as the run\'s brief.' : 'This site is not set up yet.' }</p>
					<Button type="submit" disabled={ busy || ! canRun }>
						{ busy ? 'Setting up…' : 'Set up the designs →' }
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
