import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'
import rehypeStringify from 'rehype-stringify'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'

// Built once and reused: the processor is stateless across .process() calls.
//
// Plugin order is load-bearing:
//  - remarkMath before remarkRehype, so $..$ / $$..$$ become math nodes.
//  - allowDangerousHtml + rehypeRaw preserve the raw <img> and <mark> elements
//    that preprocessMarkdown emits; without the pair they are stripped.
//  - rehypeRaw before rehypeKatex, so the raw re-parse can't mangle rendered
//    KaTeX markup.
//  - rehype-highlight v7 already downgrades an unknown code-fence language to
//    a vfile message instead of throwing, so no extra guard is needed.
const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeKatex)
  .use(rehypeHighlight)
  .use(rehypeStringify)

export async function renderMarkdown(content: string): Promise<string> {
  const file = await processor.process(content)
  return String(file)
}

// Visitor text from /graph's spaceships. Untrusted, so unlike `processor`:
//  - no allowDangerousHtml / rehypeRaw: raw HTML in the input is dropped.
//  - rehypeSanitize (GitHub's schema, which already drops javascript: hrefs,
//    event handlers and style) runs on the markdown-derived tree *before*
//    KaTeX and highlight.js, which need class and style attributes on their
//    output; their output comes from trusted code, not the visitor.
//  - img is removed: visitors cannot upload, and a remote src would hotlink
//    third-party trackers into everyone's view.
const GUEST_SCHEMA = { ...defaultSchema, tagNames: defaultSchema.tagNames?.filter((t) => t !== 'img') }

const guestProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkRehype)
  .use(rehypeSanitize, GUEST_SCHEMA)
  .use(rehypeKatex)
  .use(rehypeHighlight)
  .use(rehypeStringify)

export async function renderGuestMarkdown(content: string): Promise<string> {
  const file = await guestProcessor.process(content)
  return String(file)
}
