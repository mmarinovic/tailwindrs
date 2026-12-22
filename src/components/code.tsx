import { highlightHtml, highlightRust } from './highlight'

export function Code({ code, lang, label }: { code: string; lang: 'html' | 'rust' | 'text'; label?: string }) {
  const tokens = lang === 'html' ? highlightHtml(code) : lang === 'rust' ? highlightRust(code) : [{ kind: 'plain' as const, text: code }]
  return (
    <pre className="code" data-lang={lang} aria-label={label}>
      <code>
        {tokens.map((token, index) =>
          token.kind === 'plain' ? token.text : (
            <span key={index} className={`tok-${token.kind}`}>
              {token.text}
            </span>
          ),
        )}
      </code>
    </pre>
  )
}
