import { useState } from 'react';

/** The command behind what is on screen, always visible, one click to copy. */
export function CliMirror( { command, label = 'Reading output of' }: { command: string; label?: string } ) {
	const [ copied, setCopied ] = useState( false );
	return (
		<div className="flex min-w-0 items-center gap-2 rounded-full bg-stone-900 py-1 pr-1 pl-3 text-xs text-stone-300">
			<span className="shrink-0 text-stone-400">{ label }</span>
			<code className="truncate font-mono text-emerald-300" title={ command }>
				{ command }
			</code>
			<button
				type="button"
				className="shrink-0 rounded-full bg-stone-700 px-2 py-0.5 text-stone-100 hover:bg-stone-600"
				onClick={ () => {
					void navigator.clipboard?.writeText( command );
					setCopied( true );
					setTimeout( () => setCopied( false ), 1200 );
				} }
			>
				{ copied ? 'Copied' : 'Copy' }
			</button>
		</div>
	);
}
