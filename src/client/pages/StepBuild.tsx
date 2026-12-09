import { useState } from 'react';
import type { StudioDetail } from '../../shared/types';
import { postJson } from '../api';
import { DesignPreview, DeviceToggle, type Device } from '../components/DesignPreview';
import { Button, CopyBlock, StepHeader } from '../components/ui';
import { nameOf } from './StepChoose';

/** The words to paste into Claude Code (or any agent) in the theme, so it builds from what was chosen here. */
export function buildPrompt( detail: StudioDetail, chosen: string[] ): string {
	const dir = detail.summary.dir;
	const names = chosen.map( ( id ) => `${ nameOf( id ) } (${ dir }/${ id })` );
	const two = chosen.length > 1;
	return `I'm designing ${ detail.title || 'this site' } with this theme. Follow AGENTS.md and docs/playbook.md.

The first-screen studio is done: seed ${ detail.record.seed }, folder ${ dir }. I chose ${ names.join( ' and ' ) }. The run is recorded in docs/design/studio.json.

For ${ two ? 'each chosen design' : 'the chosen design' }:
1. Look at desktop.png and phone.png in its folder, and read its thumb.html and notes.json. That picture is the first screen: keep its idea, its layout and its type scale.
2. Write a proposal from it as the playbook says (concept, tokens, header, home sections, inner pages), and draw its sketch with \`composer design -- --answers=<file> --sketch=<name>\`.

Show me ${ two ? 'both sketches' : 'the sketch' }. When I say go, apply ${ two ? 'the one I choose' : 'it' } with \`composer design -- --answers=<file>\`, build the blocks it needs, and run \`composer check\` until it passes.`;
}

export function BuildPanel( { detail, chosen, onBack }: { detail: StudioDetail; chosen: string[]; onBack: () => void } ) {
	const [ note, setNote ] = useState<string | null>( null );
	const prompt = buildPrompt( detail, chosen );
	return (
		<div>
			<button type="button" className="mb-4 text-sm font-medium text-stone-500 hover:text-ink" onClick={ onBack }>
				← Back to the designs
			</button>
			<StepHeader n={ 4 } title="Build it with Claude">
				<p>You've chosen { chosen.map( nameOf ).join( ' and ' ) }. Claude now turns { chosen.length > 1 ? 'them' : 'it' } into a real WordPress theme, in your editor, where you can watch and steer it.</p>
			</StepHeader>
			<ol className="space-y-5">
				<li>
					<p className="text-sm font-semibold">1. Open the theme in VS Code</p>
					<div className="mt-2 flex flex-wrap items-center gap-2">
						<Button
							tone="secondary"
							onClick={ () =>
								postJson<{ opened: string }>( '/api/open-editor', {} ).then(
									() => setNote( 'Opened in VS Code.' ),
									( e: Error ) => setNote( e.message )
								)
							}
						>
							Open in VS Code
						</Button>
						<code className="truncate font-mono text-xs text-stone-500">{ detail.target }</code>
					</div>
					{ note && <p className="mt-1 text-sm text-stone-600">{ note }</p> }
				</li>
				<li>
					<p className="text-sm font-semibold">2. Start Claude Code in that folder</p>
					<p className="mt-1 text-sm text-stone-600">The Claude Code panel in VS Code, or run <code className="font-mono">claude</code> in its terminal. Any coding agent that reads AGENTS.md works.</p>
				</li>
				<li>
					<p className="text-sm font-semibold">3. Paste this</p>
					<div className="mt-2">
						<CopyBlock text={ prompt } label="Prompt for Claude Code" rows={ 16 } />
					</div>
				</li>
				<li>
					<p className="text-sm font-semibold">4. Review the sketches it shows you and say which to build</p>
					<p className="mt-1 text-sm text-stone-600">It applies the design, builds the blocks and runs the theme's checks until they pass. Start a new run here any time for another site.</p>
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
