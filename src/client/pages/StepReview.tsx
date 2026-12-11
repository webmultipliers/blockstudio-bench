import { useState } from 'react';
import type { PreviewState, StudioDetail } from '../../shared/types';
import { postJson } from '../api';
import { DeviceToggle, type Device } from '../components/DesignPreview';
import { Button, CopyBlock, StepHeader } from '../components/ui';
import { reviewPrompt } from '../prompts';

const STOPPED: PreviewState = { state: 'stopped', url: null, detail: '', log: [] };

/** Step 6, left: once the site check passes, the site in Cove and a design review of it. */
export function ReviewPanel( { detail, preview, onBack }: { detail: StudioDetail; preview: PreviewState | null; onBack: () => void } ) {
	const slug = detail.site?.slug ?? '';
	const p = preview ?? STOPPED;
	const ready = detail.build?.ready;
	const built = Boolean( ready?.passed );
	const [ error, setError ] = useState<string | null>( null );
	const setUp = () => {
		setError( null );
		postJson( `/api/sites/${ slug }/preview`, {} ).catch( ( e: Error ) => setError( e.message ) );
	};
	const signIn = async () => {
		setError( null );
		// Opened first, filled in after: a window opened after an await is blocked as a pop-up.
		const tab = window.open( 'about:blank', '_blank' );
		try {
			const { url } = await postJson<{ url: string }>( `/api/sites/${ slug }/preview/login`, {} );
			if ( tab ) {
				tab.location.href = url;
			}
		} catch ( e ) {
			tab?.close();
			setError( ( e as Error ).message );
		}
	};
	return (
		<div>
			<button type="button" className="mb-4 text-sm font-medium text-stone-500 hover:text-ink" onClick={ onBack }>
				← Back to the build
			</button>
			<StepHeader n={ 6 } title="Try and review the site">
				<p>{ built ? `${ detail.site?.name ?? 'The site' } is built and passes the site checks. Open it in Cove and click through it, then have a fresh Claude review its design.` : 'Claude is still building the site (step 5). This opens up once the site checks pass.' }</p>
			</StepHeader>

			<section className={ `rounded-2xl bg-white p-4 ring-1 ring-black/5 ${ built ? '' : 'opacity-60' }` }>
				<h2 className="text-sm font-semibold">Run it in Cove</h2>
				<p className="mt-1 text-sm text-stone-600">
					Bench makes <span className="font-medium">{ slug }.localhost</span> in Cove (once), points it at this theme and adds its pages. The theme stays in your workspace; Cove keeps WordPress and its database in its own folder. Files Claude changes show on the next reload.
				</p>
				<div className="mt-3 flex flex-wrap items-center gap-2">
					{ p.state === 'ready' && p.url ? (
						<>
							<a href={ p.url } target="_blank" rel="noreferrer" className="inline-flex items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500">
								Open the site ↗
							</a>
							<Button tone="secondary" onClick={ () => void signIn() }>
								WordPress admin ↗
							</Button>
							<Button tone="ghost" disabled={ ! built } onClick={ setUp }>
								Update pages
							</Button>
						</>
					) : p.state === 'starting' ? (
						<Button disabled>Setting up…</Button>
					) : (
						<Button disabled={ ! built } onClick={ setUp }>
							{ p.state === 'failed' ? 'Try again' : 'Set up the site in Cove' }
						</Button>
					) }
				</div>
				{ ( p.state === 'starting' || p.state === 'stopped' ) && p.detail && <p className="mt-2 text-sm text-stone-600">{ p.detail }</p> }
				{ p.state === 'ready' && <p className="mt-3 text-xs leading-relaxed text-stone-500">At { p.url }. WordPress admin signs you in with a one-time link from Cove. Press Update pages after Claude adds or changes a page.</p> }
				{ p.state === 'failed' && (
					<div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
						<p>{ p.detail || 'Setting up stopped.' }</p>
						{ p.log.length > 0 && <pre className="mt-2 max-h-40 overflow-auto font-mono text-[11px] whitespace-pre-wrap">{ p.log.slice( -12 ).join( '\n' ) }</pre> }
					</div>
				) }
			</section>

			{ built && p.state === 'ready' && p.url && (
				<section className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-black/5">
					<h2 className="text-sm font-semibold">Get a design review</h2>
					<p className="mt-1 text-sm text-stone-600">The checks say the site works, not that it looks good. Start a new Claude chat, not the one that drew and built the site, paste this into it, and Claude reviews the built pages with a design reviewer, fixes what is weak and tells you what it changed. It keeps the design you picked.</p>
					<div className="mt-3">
						<CopyBlock text={ reviewPrompt( detail, p.url ) } label="Paste into a new chat" rows={ 7 } />
					</div>
				</section>
			) }

			{ built && ( p.state !== 'ready' || ! p.url ) && <p className="mt-5 text-sm text-stone-500">The design review prompt appears here once the site is running in Cove.</p> }
			{ error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{ error }</p> }
		</div>
	);
}

/** Steps 6 and 7, right: the site in Cove, or what to expect before it is there. */
export function SiteCanvas( { detail, preview, idle }: { detail: StudioDetail; preview: PreviewState | null; idle?: string } ) {
	const [ device, setDevice ] = useState<Device>( 'desktop' );
	const p = preview ?? STOPPED;
	if ( p.state !== 'ready' || ! p.url ) {
		return (
			<div className="grid h-full place-items-center">
				<div className="max-w-sm text-center text-sm text-stone-500">
					{ p.state === 'starting' ? (
						<>
							<p className="font-medium text-ink">{ p.detail }</p>
							<pre className="mt-3 max-h-48 overflow-auto text-left font-mono text-[11px] whitespace-pre-wrap">{ p.log.slice( -8 ).join( '\n' ) }</pre>
						</>
					) : detail.build?.ready?.passed ? (
						<p>{ idle ?? 'Press “Set up the site in Cove” and it opens here.' }</p>
					) : (
						<p>The site shows here once Claude has finished building it.</p>
					) }
				</div>
			</div>
		);
	}
	return (
		<div className="flex h-full flex-col gap-4">
			<div className="flex justify-center">
				<DeviceToggle device={ device } onChange={ setDevice } />
			</div>
			<div className="min-h-[480px] flex-1">
				{ device === 'phone' ? (
					<div className="flex h-full items-start justify-center overflow-auto py-2">
						<div className="rounded-[2.5rem] bg-ink p-3 shadow-2xl">
							<iframe title="The site on a phone" src={ `${ p.url }/` } className="h-[780px] w-[390px] rounded-[1.9rem] bg-white" />
						</div>
					</div>
				) : (
					<div className="flex h-full flex-col overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-black/10">
						<iframe title="The site on a desktop" src={ `${ p.url }/` } className="w-full flex-1 bg-white" />
					</div>
				) }
			</div>
		</div>
	);
}
