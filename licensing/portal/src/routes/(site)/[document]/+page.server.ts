import { error } from '@sveltejs/kit';
import { legalDocument, legalDocumentNames } from '#lib/server/legal.js';
import type { EntryGenerator, PageServerLoad } from './$types';

export const entries: EntryGenerator = () => legalDocumentNames.map((document) => ({ document }));

export const load: PageServerLoad = ({ params }) => legalDocument(params.document) ?? error(404);
