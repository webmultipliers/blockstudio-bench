import { useState } from 'react';
import type { PreviewState, StudioDetail } from '../../shared/types';
import { download, postJson } from '../api';
import { DeviceToggle, type Device } from '../components/DesignPreview';
import { Button, StepHeader } from '../components/ui';

const STOPPED: PreviewState = { state: 'stopped', url: null, detail: '', log: [] };

/** Step 6, left: run the site in a local WordPress, and download the theme. */
export function TestPanel( { detail, preview, onBack }: { detail: StudioDetail; preview: PreviewState | null; onBack: () => void } ) {
	const slug = detail.site?.slug ?? '';
	const p = preview ?? STOPPED;
	const [ error, setError ] = useState<string | null>( null );
	const [ zipping, setZipping ] = useState( false );
	const start = () => {
		setError( null );
		postJson( `/api/sites/${ slug }/preview`, {} ).catch( ( e: Error ) => setError( e.message ) );
	};
	const stop = () => postJson( `/api/sites/${ slug }/preview/stop`, {} ).catch( ( e: Error ) => setError( e.message ) );
	const zip = async () => {
		setError( null );
		setZipping( true );
		try {
			await download( `/api/sites/${ slug }/theme.zip`, `${ slug }-theme.zip` );
		} catch ( e ) {
			setError( ( e as Error ).message );
		} finally {
			setZipping( false );
		}
	};
	return (
		<div>
			<button type="button" className="mb-4 text-sm font-medium text-stone-500 hover:text-ink" onClick={ onBack }>
				← Back to the proposal
			</button>
			<StepHeader n={ 6 } title="Try the site">
				<p>The design is applied to { detail.site?.name ?? 'the site' }'s theme. Run it in a WordPress on this computer to click through it, then download the theme to put it on a real site.</p>
			</StepHeader>

			<section className="rounded-2xl bg-white p-4 ring-1 ring-black/5">
				<h2 className="text-sm font-semibold">Run it on this computer</h2>
				<p className="mt-1 text-sm text-stone-600">A throwaway WordPress (WordPress Playground) with this theme and its pages. Nothing to install; stopping it throws it away, and your theme files are never changed by it.</p>
				<div className="mt-3 flex flex-wrap items-center gap-2">
					{ p.state === 'ready' && p.url ? (
						<>
							<a href={ p.url } target="_blank" rel="noreferrer" className="inline-flex items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500">
								Open the site ↗
							</a>
							<a href={ `${ p.url }/wp-admin/` } target="_blank" rel="noreferrer" className="inline-flex items-center rounded-lg bg-white px-4 py-2 text-sm font-semibold ring-1 ring-black/10 hover:bg-stone-50">
								WordPress admin ↗
							</a>
							<Button tone="ghost" onClick={ start }>
								Restart
							</Button>
							<Button tone="ghost" onClick={ () => void stop() }>
								Stop
							</Button>
						</>
					) : p.state === 'starting' ? (
						<>
							<Button disabled>Starting…</Button>
							<Button tone="ghost" onClick={ () => void stop() }>
								Cancel
							</Button>
						</>
					) : (
						<Button onClick={ start }>{ p.state === 'failed' ? 'Try again' : 'Start the site' }</Button>
					) }
				</div>
				{ p.state === 'starting' && <p className="mt-2 text-sm text-stone-600">{ p.detail }</p> }
				{ p.state === 'ready' && (
					<p className="mt-3 text-xs leading-relaxed text-stone-500">
						At { p.url }. Admin sign-in: <code className="font-mono">admin</code> / <code className="font-mono">password</code>. Theme files Claude changes show on the next reload; press Restart to load pages Claude added or changed.
					</p>
				) }
				{ p.state === 'failed' && (
					<div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
						<p>{ p.detail || 'WordPress stopped.' }</p>
						{ p.log.length > 0 && <pre className="mt-2 max-h-40 overflow-auto font-mono text-[11px] whitespace-pre-wrap">{ p.log.slice( -12 ).join( '\n' ) }</pre> }
					</div>
				) }
			</section>

			<section className="mt-5 rounded-2xl bg-white p-4 ring-1 ring-black/5">
				<h2 className="text-sm font-semibold">Use it on a real WordPress</h2>
				<p className="mt-1 text-sm text-stone-600">
					A zip of the theme as it is now, with Blockstudio included, the same way the theme's releases are made. In that site's admin: <span className="font-medium">Appearance → Themes → Add New Theme → Upload Theme</span>, then activate it. Its pages are added when the site's deploy runs <code className="font-mono text-xs">scripts/post-deploy.sh</code>.
				</p>
				<Button tone="secondary" className="mt-3" disabled={ zipping } onClick={ () => void zip() }>
					{ zipping ? 'Building the zip (a minute)…' : 'Download the theme (.zip)' }
				</Button>
				<p className="mt-3 text-xs text-stone-500">
					The theme's code is in <code className="font-mono">{ detail.target }</code>, its own git repository, if you'd rather push it to GitHub and deploy from there.
				</p>
			</section>
			{ error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{ error }</p> }
		</div>
	);
}

/** Step 6, right: the running site itself, or what to expect before it runs. */
export function TestCanvas( { preview }: { preview: PreviewState | null } ) {
	const [ device, setDevice ] = useState<Device>( 'desktop' );
	const p = preview ?? STOPPED;
	if ( p.state !== 'ready' || ! p.url ) {
		return (
			<div className="grid h-full place-items-center">
				<div className="max-w-sm text-center text-sm text-stone-500">
					{ p.state === 'starting' ? (
						<>
							<p className="font-medium text-ink">Starting WordPress…</p>
							<pre className="mt-3 max-h-48 overflow-auto text-left font-mono text-[11px] whitespace-pre-wrap">{ p.log.slice( -8 ).join( '\n' ) }</pre>
						</>
					) : (
						<p>Press “Start the site” and it opens here.</p>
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
