import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

interface CodeBlockProps {
  title?: string;
  code: string;
  language?: string;
}

export function CodeBlock({ title, code, language = 'powershell' }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-700/60 bg-obsidian-950/90">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2 text-xs text-slate-400">
        <span className="font-mono uppercase tracking-wider text-slate-400">
          {title ?? language}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/70 bg-obsidian-850 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-cyan-400/60 hover:text-cyan-200"
          aria-label={`Copy ${title ?? 'code snippet'}`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-cyan-100/95 sm:text-sm">
        <code>{code}</code>
      </pre>
    </div>
  );
}
