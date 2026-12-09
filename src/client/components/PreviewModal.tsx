import { useEffect, useRef } from 'react';
import { previewUrl } from '../api';

/**
 * A candidate's own page, as its designer wrote it. The iframe has an
 * empty sandbox and the server sends CSP sandbox too, so the page runs no
 * script and has no origin it could reach the Bench API from.
 */
export function PreviewModal( { seed, id, dark, onClose }: { seed: number; id: string; dark: boolean; onClose: () => void } ) {
	const dialog = useRef<HTMLDialogElement>( null );
	useEffect( () => {
		dialog.current?.showModal();
	}, [] );
	return (
		<dialog ref={ dialog } onClose={ onClose } className="m-auto h-[90vh] w-[95vw] max-w-none rounded-lg p-0 backdrop:bg-stone-900/60">
			<div className="flex h-full flex-col">
				<div className="flex items-center justify-between border-b border-stone-200 px-4 py-2 text-sm">
					<span>
						<strong className="font-mono">{ id }</strong>
						{ dark ? ' · dark' : '' } · sandboxed, scripts off
					</span>
					<button type="button" className="rounded px-2 py-1 hover:bg-stone-100" onClick={ () => dialog.current?.close() }>
						Close
					</button>
				</div>
				<div className="flex flex-1 gap-4 overflow-auto bg-stone-100 p-4">
					<iframe title={ `${ id } at desktop width` } sandbox="" src={ previewUrl( seed, id, dark ) } className="h-full min-w-[1024px] flex-1 border border-stone-300 bg-white" />
					<iframe title={ `${ id } at phone width` } sandbox="" src={ previewUrl( seed, id, dark ) } className="h-full w-[412px] shrink-0 border border-stone-300 bg-white" />
				</div>
			</div>
		</dialog>
	);
}
