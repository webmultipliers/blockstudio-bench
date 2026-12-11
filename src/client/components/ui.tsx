import { useState } from 'react';
import { STEPS } from '../wizard';

export function Button( { tone = 'primary', className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { tone?: 'primary' | 'secondary' | 'ghost' } ) {
	const tones = {
		primary: 'bg-accent text-white shadow-sm hover:bg-indigo-500',
		secondary: 'bg-white text-ink ring-1 ring-black/10 shadow-sm hover:bg-stone-50',
		ghost: 'text-stone-600 hover:bg-black/5',
	};
	return <button type="button" { ...props } className={ `inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${ tones[ tone ] } ${ className }` } />;
}

export function Card( { className = '', children }: { className?: string; children: React.ReactNode } ) {
	return <div className={ `rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(0,0,0,0.12)] ring-1 ring-black/5 ${ className }` }>{ children }</div>;
}

/** A step's title in the left panel, under a small "Step n of 6" (the icon bar names steps in one word). */
export function StepHeader( { n, title, children }: { n: number; title: string; children?: React.ReactNode } ) {
	return (
		<header className="mb-6">
			<p className="text-xs font-semibold tracking-widest text-accent uppercase">Step { n } of { STEPS.length }</p>
			<h1 className="mt-1 text-2xl font-semibold tracking-tight">{ title }</h1>
			{ children && <div className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-600">{ children }</div> }
		</header>
	);
}

export function CopyBlock( { text, label, rows }: { text: string; label?: string; rows?: number } ) {
	const [ copied, setCopied ] = useState( false );
	return (
		<div className="overflow-hidden rounded-xl bg-ink text-stone-100">
			<div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-stone-400">
				<span>{ label ?? 'Copy this' }</span>
				<button
					type="button"
					className="rounded-md bg-white/10 px-2.5 py-1 font-medium text-white hover:bg-white/20"
					onClick={ () => {
						void navigator.clipboard?.writeText( text );
						setCopied( true );
						setTimeout( () => setCopied( false ), 1500 );
					} }
				>
					{ copied ? 'Copied ✓' : 'Copy' }
				</button>
			</div>
			<pre className="overflow-auto px-4 py-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap" style={ rows ? { maxHeight: `${ rows * 1.6 }rem` } : undefined }>
				{ text }
			</pre>
		</div>
	);
}
