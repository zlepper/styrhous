import { Marked } from 'marked';
import license from '../../../../../LICENSE.md?raw';
import privacy from '../../../../../legal/PRIVACY_POLICY.md?raw';
import terms from '../../../../../legal/TERMS_OF_SERVICE.md?raw';
import thirdPartyNotices from '../../../../../legal/THIRD_PARTY_NOTICES.md?raw';

export type LegalDocument = Readonly<{
  title: string;
  effectiveDate: string | null;
  html: string;
}>;

/** The repository's legal documents, keyed by their path on the website. */
const sources: Readonly<Record<string, string>> = {
  terms,
  privacy,
  license,
  'third-party-notices': thirdPartyNotices
};

/** Links between the documents are written for the repository, so they point at files. */
const pagesByFile: Readonly<Record<string, string>> = {
  'LICENSE.md': '/license',
  'PRIVACY_POLICY.md': '/privacy',
  'TERMS_OF_SERVICE.md': '/terms',
  'THIRD_PARTY_NOTICES.md': '/third-party-notices'
};

export const legalDocumentNames = Object.keys(sources);

const escapeHtml = (text: string) =>
  text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);

const headingId = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const markdown = new Marked({
  renderer: {
    heading({ tokens, depth, text }) {
      return `<h${depth} id="${headingId(text)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
    },
    link({ href, tokens }) {
      return `<a href="${escapeHtml(pageLink(href))}">${this.parser.parseInline(tokens)}</a>`;
    },
    codespan({ text }) {
      const code = escapeHtml(text);
      return /^[^\s@/]+@[^\s@/]+$/.test(text) ? `<a href="mailto:${code}">${code}</a>` : `<code>${code}</code>`;
    }
  },
  hooks: {
    // Wide tables scroll inside their own box on narrow screens.
    postprocess: (html) =>
      html
        .replaceAll('<table>', '<div class="table-scroll" role="group" aria-label="Table" tabindex="0"><table>')
        .replaceAll('</table>', '</table></div>')
  }
});

function pageLink(href: string): string {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const page = pagesByFile[href.split('/').at(-1) ?? ''];
  if (!page) throw new Error(`A legal document links to ${href}, which has no page on the website.`);
  return page;
}

export function legalDocument(name: string): LegalDocument | null {
  const source = Object.hasOwn(sources, name) ? sources[name] : undefined;
  if (source === undefined) return null;

  const title = /^# (?:Styrhous )?(.+)\n/.exec(source);
  if (!title) throw new Error(`The legal document ${name} does not start with a title.`);
  const effectiveDate = /^Effective date: (.+)\n/m.exec(source);
  const body = source.replace(title[0], '').replace(effectiveDate?.[0] ?? '', '');
  return {
    title: title[1]!,
    effectiveDate: effectiveDate?.[1] ?? null,
    html: markdown.parse(body, { async: false })
  };
}
