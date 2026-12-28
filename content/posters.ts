/**
 * POSTERS OF REAL PEOPLE, for your children's rooms. A grown-up adds each one: use only photos whose owner lets anybody
 * use them, put the picture in `public/posters/`, and write where it came from in `public/posters/CREDITS.md`.
 * They show up in every room under "Walls and rugs", and Doodle can hang them too.
 *
 *   'my-hero': { name: 'My Hero', words: /\bhero\b/i, image: '/posters/my-hero.jpg', credit: 'Photo: Somebody, CC BY 4.0',
 *                says: 'What they are known for.', shirt: '#26365f', hat: '#b9c2cc' },
 */
import type { Poster } from '../src/inside/pieces.ts';

export const posters: Record<string, Poster> = {};
