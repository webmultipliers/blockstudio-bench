import { useState } from 'react';
import type { StudioDetail } from '../../shared/types';
import { DesignPreview, DeviceToggle, type Device } from '../components/DesignPreview';
import { CopyBlock, StepHeader } from '../components/ui';
import { buildPrompt } from '../prompts';

export { buildPrompt };
import { nameOf } from './StepChoose';

export function BuildPanel( { detail, chosen, onBack }: { detail: StudioDetail; chosen: string[]; onBack: () => void } ) {
	const prompt = buildPrompt( detail, chosen );
	return (
		<div>
			<button type="button" className="mb-4 text-sm font-medium text-stone-500 hover:text-ink" onClick={ onBack }>
				← Back to the designs
			</button>
			<StepHeader n={ 4 } title="Hand it to Claude">
				<p>You've chosen { chosen.map( nameOf ).join( ' and ' ) }. Claude now turns { chosen.length > 1 ? 'them' : 'it' } into a real WordPress theme, in your editor, where you can watch and steer it.</p>
			</StepHeader>
			<ol className="space-y-5">
				<li>
					<p className="text-sm font-semibold">1. Start a new chat in the Claude panel in VS Code</p>
					<p className="mt-1 text-sm text-stone-600">A fresh conversation, so it starts from the theme's own instructions. The site's code is in <code className="font-mono text-xs">{ detail.target }</code>.</p>
				</li>
				<li>
					<p className="text-sm font-semibold">2. Paste this and send it</p>
					<div className="mt-2">
						<CopyBlock text={ prompt } label="Prompt for Claude" rows={ 16 } />
					</div>
				</li>
				<li>
					<p className="text-sm font-semibold">3. Come back here for the { chosen.length > 1 ? 'proposals' : 'proposal' }</p>
					<p className="mt-1 text-sm text-stone-600">Claude writes { chosen.length > 1 ? 'one proposal per design you chose' : 'one proposal from your design' } and sketches it. Bench opens step 5 by itself as soon as the sketch lands, with Claude's questions beside it.</p>
				</li>
			</ol>
		</div>
	);
}

export function BuildCanvas( { detail, chosen }: { detail: StudioDetail; chosen: string[] } ) {
	const [ device, setDevice ] = useState<Device>( 'desktop' );
	return (
		<div className="flex h-full flex-col gap-4">
			<div className="flex justify-center">
				<DeviceToggle device={ device } onChange={ setDevice } />
			</div>
			<div className={ `grid min-h-0 flex-1 gap-5 ${ chosen.length > 1 && device === 'desktop' ? 'xl:grid-cols-2' : '' }` }>
				{ chosen.map( ( id ) => (
					<div key={ id } className="flex min-h-[420px] flex-col gap-2">
						<p className="text-sm font-semibold">{ nameOf( id ) }</p>
						<div className="min-h-0 flex-1">
							<DesignPreview seed={ detail.record.seed } id={ id } device={ device } version={ detail.summary.modified } />
						</div>
					</div>
				) ) }
			</div>
		</div>
	);
}
