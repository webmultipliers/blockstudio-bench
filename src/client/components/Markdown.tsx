/**
 * The little Markdown Claude writes in PROPOSALS.md: headings, lists,
 * paragraphs, **bold**, *italic* and `code`. Rendered as React elements,
 * never as HTML, so nothing in the file can run or style the page.
 */
import type { ReactNode } from 'react';

function inline( text: string, key: string ): ReactNode[] {
	const out: ReactNode[] = [];
	const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)]+\))/g;
	let last = 0;
	let i = 0;
	for ( const match of text.matchAll( pattern ) ) {
		const at = match.index ?? 0;
		if ( at > last ) {
			out.push( text.slice( last, at ) );
		}
		const token = match[ 0 ];
		const k = `${ key }-${ i++ }`;
		if ( token.startsWith( '**' ) ) {
			out.push( <strong key={ k } className="font-semibold text-ink">{ token.slice( 2, -2 ) }</strong> );
		} else if ( token.startsWith( '`' ) ) {
			out.push( <code key={ k } className="rounded bg-black/5 px-1 font-mono text-[12px]">{ token.slice( 1, -1 ) }</code> );
		} else if ( token.startsWith( '[' ) ) {
			out.push( token.slice( 1, token.indexOf( '](' ) ) );
		} else {
			out.push( <em key={ k }>{ token.slice( 1, -1 ) }</em> );
		}
		last = at + token.length;
	}
	if ( last < text.length ) {
		out.push( text.slice( last ) );
	}
	return out;
}

export function Markdown( { text }: { text: string } ) {
	const blocks: ReactNode[] = [];
	const lines = text.replace( /\r\n?/g, '\n' ).split( '\n' );
	let list: { depth: number; text: string }[] = [];
	let para: string[] = [];
	const flush = () => {
		if ( para.length ) {
			blocks.push( <p key={ `p${ blocks.length }` }>{ inline( para.join( ' ' ), `p${ blocks.length }` ) }</p> );
			para = [];
		}
		if ( list.length ) {
			const items = list;
			blocks.push(
				<ul key={ `u${ blocks.length }` } className="space-y-1">
					{ items.map( ( item, n ) => (
						<li key={ n } className="flex gap-2" style={ { paddingLeft: `${ item.depth * 1 }rem` } }>
							<span className="text-stone-400">•</span>
							<span>{ inline( item.text, `l${ blocks.length }-${ n }` ) }</span>
						</li>
					) ) }
				</ul>
			);
			list = [];
		}
	};
	for ( const line of lines ) {
		const heading = /^(#{1,6})\s+(.*)$/.exec( line );
		const item = /^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/.exec( line );
		if ( heading ) {
			flush();
			const level = heading[ 1 ]!.length;
			const k = `h${ blocks.length }`;
			blocks.push( level <= 1 ? <h2 key={ k } className="text-base font-semibold text-ink">{ inline( heading[ 2 ]!, k ) }</h2> : <h3 key={ k } className="pt-2 text-sm font-semibold text-ink">{ inline( heading[ 2 ]!, k ) }</h3> );
		} else if ( item ) {
			if ( para.length ) {
				flush();
			}
			list.push( { depth: Math.floor( item[ 1 ]!.length / 2 ), text: item[ 2 ]! } );
		} else if ( ! line.trim() ) {
			flush();
		} else if ( list.length && /^\s+/.test( line ) ) {
			list[ list.length - 1 ]!.text += ` ${ line.trim() }`;
		} else {
			if ( list.length ) {
				flush();
			}
			para.push( line.trim() );
		}
	}
	flush();
	return <div className="space-y-3 text-sm leading-relaxed text-stone-700">{ blocks }</div>;
}
