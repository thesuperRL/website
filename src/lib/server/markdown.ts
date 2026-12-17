import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'
import rehypeRaw from 'rehype-raw'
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
