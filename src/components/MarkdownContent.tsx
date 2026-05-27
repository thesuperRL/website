/**
 * MarkdownContent — async React Server Component.
 *
 * Renders Obsidian-flavoured Markdown via next-mdx-remote with:
 *   - remark-gfm      (tables, strikethrough, task lists, …)
 *   - rehype-highlight (syntax highlighting via highlight.js / atom-one-dark)
 *
 * Obsidian syntax handled before parsing:
 *   - [[wikilinks]]  → standard markdown links
 *   - ![[embeds]]    → vault images via /vault-media/…
 *   - ==highlights== → <mark>
 */

import { MDXRemote } from 'next-mdx-remote/rsc'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import { preprocessMarkdown } from '@/lib/vault'

interface Props {
  content:            string
  /** Vault-relative path to the source .md file (for resolving ![[images]]). */
  noteRelativePath?:  string
  /** Optional accent colour injected for the `<mark>` element */
  accentColor?:       string
}

export default async function MarkdownContent({ content, noteRelativePath, accentColor }: Props) {
  const processed = preprocessMarkdown(content, { noteRelativePath })

  return (
    <article
      className="
        prose prose-invert prose-lg max-w-none
        prose-headings:font-bold prose-headings:tracking-tight
        prose-h1:text-4xl prose-h2:text-2xl prose-h3:text-xl
        prose-p:leading-relaxed
        prose-a:no-underline prose-a:font-medium
        hover:prose-a:underline
        prose-blockquote:not-italic prose-blockquote:font-normal
        prose-table:text-sm
        prose-img:rounded-lg
        prose-hr:my-8
      "
      style={
        accentColor
          ? ({
              '--tw-prose-links': accentColor,
              '--tw-prose-quote-borders': accentColor,
            } as React.CSSProperties)
          : undefined
      }
    >
      <MDXRemote
        source={processed}
        options={{
          mdxOptions: {
            remarkPlugins: [remarkGfm],
            rehypePlugins: [rehypeHighlight],
          },
        }}
      />
    </article>
  )
}
