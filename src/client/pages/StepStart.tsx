import type { SiteDetail } from '../../shared/types';
import { Card, CopyBlock } from '../components/ui';
import { startPrompt } from '../prompts';

/**
 * Step 1 happens in the chat panel in VS Code, not here: this page says
 * how, then waits for the run Claude starts and opens it.
 */
export function StepStart( { site }: { site: SiteDetail } ) {
	const started = site.sessions.some( ( s ) => s.source === 'studio' );
	return (
		<div>
			<p className="text-xs font-semibold tracking-widest text-accent uppercase">Step 1 of 4</p>
			<h1 className="mt-1 text-3xl font-semibold tracking-tight">Tell Claude about { site.name }</h1>
			<p className="mt-3 max-w-xl text-[15px] leading-relaxed text-stone-600">
				You talk to Claude in VS Code's chat panel. It asks about the business, writes the brief with you, and starts drawing. This page follows along and shows the designs as they land.
			</p>
			<Card className="mt-8 p-6">
				<ol className="space-y-6">
					<li className="flex gap-4">
						<span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent">1</span>
						<div>
							<p className="font-semibold">Open the Claude chat panel in VS Code</p>
							<p className="mt-1 text-sm text-stone-600">
								Click the Claude icon (the orange spark) at the top right of the editor or in the sidebar, or press <kbd className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-xs">Cmd</kbd> <kbd className="rounded bg-black/5 px-1.5 py-0.5 font-mono text-xs">Esc</kbd>. Start a new chat.
							</p>
						</div>
					</li>
					<li className="flex gap-4">
						<span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent">2</span>
						<div className="min-w-0 flex-1">
							<p className="font-semibold">Send this as your first message</p>
							<div className="mt-2">
								<CopyBlock text={ startPrompt( site ) } label="Paste into the chat" />
							</div>
						</div>
					</li>
					<li className="flex gap-4">
						<span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent">3</span>
						<div>
							<p className="font-semibold">Answer its questions in the chat</p>
							<p className="mt-1 text-sm text-stone-600">What the business is and who it's for, the headline, what you want visitors to do, the true facts (services, area, hours), and how it should sound. Use real details: Claude never invents facts. It shows you the brief to check before it starts.</p>
						</div>
					</li>
					<li className="flex gap-4">
						<span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent">4</span>
						<div>
							<p className="font-semibold">Allow the commands it asks to run</p>
							<p className="mt-1 text-sm text-stone-600">It uses the theme's own tools to set up the run, take screenshots and check them. Everything stays in this site's folder.</p>
						</div>
					</li>
				</ol>
				{ ! started && (
					<div className="mt-6 flex items-center gap-3 border-t border-black/5 pt-5 text-sm text-stone-600">
						<span className="relative flex h-2.5 w-2.5">
							<span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
							<span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
						</span>
						Waiting for Claude to start a design run. This page opens it by itself.
					</div>
				) }
			</Card>
		</div>
	);
}
