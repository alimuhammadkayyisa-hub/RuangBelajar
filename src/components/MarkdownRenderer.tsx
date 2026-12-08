import React, { useMemo } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import {
  normalizeMathDelimiters,
  sanitizeMarkdownLinkUrl,
} from '../utils/markdownMath';

export interface MarkdownRendererProps {
  content: string;
  className?: string;
  /**
   * 'auto' inherits current text color (supports both Light Mode and Dark Mode containers).
   * 'inverted' adapts inline code & border contrast for dark-filled surfaces (e.g. Navy bubbles).
   */
  variant?: 'auto' | 'inverted';
}

export function MarkdownRenderer({
  content,
  className = '',
  variant = 'auto',
}: MarkdownRendererProps) {
  const processedContent = useMemo(
    () => normalizeMathDelimiters(content),
    [content]
  );

  const isInverted = variant === 'inverted';

  const components: Components = useMemo(
    () => ({
      h1: ({ children }) => (
        <h1 className="font-headline font-bold text-base sm:text-lg text-inherit mt-3 mb-1.5 first:mt-0">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="font-headline font-bold text-sm sm:text-base text-inherit mt-3 mb-1.5 first:mt-0">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="font-headline font-semibold text-xs sm:text-sm text-inherit mt-2.5 mb-1 first:mt-0">
          {children}
        </h3>
      ),
      p: ({ children }) => (
        <p className="leading-relaxed mb-2 last:mb-0 break-words">{children}</p>
      ),
      ul: ({ children }) => (
        <ul className="list-disc pl-5 mb-2 last:mb-0 space-y-1">{children}</ul>
      ),
      ol: ({ children }) => (
        <ol className="list-decimal pl-5 mb-2 last:mb-0 space-y-1">{children}</ol>
      ),
      li: ({ children }) => <li className="leading-relaxed">{children}</li>,
      blockquote: ({ children }) => (
        <blockquote
          className={`border-l-2 pl-3 my-2 italic opacity-90 ${
            isInverted ? 'border-dandelion/80' : 'border-navy/40'
          }`}
        >
          {children}
        </blockquote>
      ),
      hr: () => (
        <hr
          className={`my-3 border-t ${
            isInverted ? 'border-ivory/20' : 'border-light-outline-variant'
          }`}
        />
      ),
      a: ({ href, children }) => {
        const safeHref = sanitizeMarkdownLinkUrl(href);
        if (!safeHref) {
          return <span className="underline opacity-80">{children}</span>;
        }
        return (
          <a
            href={safeHref}
            target={safeHref.startsWith('#') ? undefined : '_blank'}
            rel={safeHref.startsWith('#') ? undefined : 'noopener noreferrer'}
            className={`underline font-medium break-all ${
              isInverted ? 'text-dandelion hover:opacity-90' : 'text-navy hover:opacity-80'
            }`}
          >
            {children}
          </a>
        );
      },
      pre: ({ children }) => (
        <pre
          className={`my-2 p-3 rounded-lg overflow-x-auto max-w-full font-mono text-[11px] leading-relaxed ${
            isInverted
              ? 'bg-on-dandelion/60 text-ivory border border-ivory/20'
              : 'bg-light-surface-container-low text-navy border border-light-outline-variant dark:bg-neutral-900 dark:text-neutral-100'
          }`}
        >
          {children}
        </pre>
      ),
      code: ({ className: codeClassName, children, ...props }) => {
        const isBlock = Boolean(codeClassName && /language-/.test(codeClassName));
        if (isBlock) {
          return (
            <code className={`${codeClassName || ''} font-mono`} {...props}>
              {children}
            </code>
          );
        }
        return (
          <code
            className={`px-1.5 py-0.5 rounded font-mono text-[0.9em] break-words ${
              isInverted
                ? 'bg-ivory/15 text-ivory'
                : 'bg-light-surface-container text-navy dark:bg-neutral-800 dark:text-neutral-100'
            }`}
            {...props}
          >
            {children}
          </code>
        );
      },
      table: ({ children }) => (
        <div className="my-2 w-full overflow-x-auto rounded-lg border border-light-outline-variant">
          <table className="w-full text-left border-collapse text-xs">{children}</table>
        </div>
      ),
      th: ({ children }) => (
        <th className="px-3 py-2 font-semibold border-b border-light-outline-variant bg-light-surface-container-low">
          {children}
        </th>
      ),
      td: ({ children }) => (
        <td className="px-3 py-1.5 border-b border-light-outline-variant/60">
          {children}
        </td>
      ),
    }),
    [isInverted]
  );

  return (
    <div
      className={`markdown-math-renderer min-w-0 w-full max-w-full text-inherit ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkMath]}
        rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false }]]}
        components={components}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
}
