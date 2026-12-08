import type { Action } from 'svelte/action';

/** Closes a modal <dialog> when the user clicks the backdrop (outside the dialog box). */
export const backdropClose: Action<HTMLDialogElement> = (node) => {
	const onClick = (event: MouseEvent) => {
		if (event.target === node) node.close();
	};
	node.addEventListener('click', onClick);
	return {
		destroy() {
			node.removeEventListener('click', onClick);
		}
	};
};
