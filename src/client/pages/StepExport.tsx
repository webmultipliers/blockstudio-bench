import { useState } from 'react';
import type { StudioDetail } from '../../shared/types';
import { download } from '../api';
import { Button, StepHeader } from '../components/ui';

/** Step 7, left: the theme as a zip any WordPress installs, and where its code is. */
export function ExportPanel( { detail, onBack }: { detail: StudioDetail; onBack: () => void } ) {
	const slug = detail.site?.slug ?? '';
	const built = Boolean( detail.build?.ready?.passed );
	const [ error, setError ] = useState<string | null>( null );
	const [ zipping, setZipping ] = useState( false );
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
				← Back to the review
			</button>
			<StepHeader n={ 7 } title="Export the theme">
				<p>Take the finished theme to a real WordPress site.</p>
			</StepHeader>
			<section className={ `rounded-2xl bg-white p-4 ring-1 ring-black/5 ${ built ? '' : 'opacity-60' }` }>
				<h2 className="text-sm font-semibold">Download the theme</h2>
				<p className="mt-1 text-sm text-stone-600">
					A zip of the theme with Blockstudio included, made the same way the theme's releases are. In that site's admin: <span className="font-medium">Appearance → Themes → Add New Theme → Upload Theme</span>, then activate it. Its pages are added when the site's deploy runs <code className="font-mono text-xs">scripts/post-deploy.sh</code>.
				</p>
				<Button className="mt-3" disabled={ ! built || zipping } onClick={ () => void zip() }>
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
