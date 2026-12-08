import type { Action } from 'svelte/action';

/** Closes an open <details> element when the user clicks outside it (or presses Escape). */
export const closeOnOutsideClick: Action<HTMLDetailsElement> = (node) => {
	const onPointerDown = (event: PointerEvent) => {
		if (!node.open) return;
		if (!node.contains(event.target as Node)) node.open = false;
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key === 'Escape' && node.open) {
			node.open = false;
			node.querySelector('summary')?.focus();
		}
	};
	const onToggle = () => {
		if (!node.open) return;
		// close any other open menu on the page
		document.querySelectorAll<HTMLDetailsElement>('details[open]').forEach((other) => {
			if (other !== node) other.open = false;
		});
	};
	document.addEventListener('pointerdown', onPointerDown, true);
	document.addEventListener('keydown', onKeyDown);
	node.addEventListener('toggle', onToggle);
	return {
		destroy() {
			document.removeEventListener('pointerdown', onPointerDown, true);
			document.removeEventListener('keydown', onKeyDown);
			node.removeEventListener('toggle', onToggle);
		}
	};
};
