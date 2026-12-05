import ReactMarkdown from 'react-markdown';
import { cn } from 'cn';

const PROSE =
  'space-y-3 leading-relaxed [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1 ' +
  '[&_strong]:font-semibold [&_a]:underline [&_a]:underline-offset-4 [&_h3]:mt-4 [&_h3]:font-semibold';

/**
 * Renders markdown to React elements. Raw HTML in the source is never rendered (no rehype-raw), and
 * there are no hooks or effects, so it works in server components.
 */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return <div className={cn(PROSE, className)}><ReactMarkdown>{children}</ReactMarkdown></div>;
}
