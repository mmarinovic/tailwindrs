export interface TocEntry {
  id: string
  number: string
  title: string
  children?: TocEntry[]
}

export function Toc({ entries }: { entries: TocEntry[] }) {
  return (
    <nav id="toc" aria-labelledby="toc-heading">
      <h2 id="toc-heading" className="toc-heading">
        Table of Contents
      </h2>
      <ol className="toc">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a href={`#${entry.id}`}>
              <span className="secno">{entry.number}</span> {entry.title}
            </a>
            {entry.children && (
              <ol>
                {entry.children.map((child) => (
                  <li key={child.id}>
                    <a href={`#${child.id}`}>
                      <span className="secno">{child.number}</span> {child.title}
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function Heading({ level, id, number, children }: { level: 2 | 3; id: string; number?: string; children: React.ReactNode }) {
  const Tag = level === 2 ? 'h2' : 'h3'
  return (
    <Tag id={id}>
      {number && <span className="secno">{number}</span>} <span className="content">{children}</span>
      <a className="self-link" href={`#${id}`} aria-label={`Permalink to this section`} />
    </Tag>
  )
}

export function Example({ number, title, children }: { number: number; title?: string; children: React.ReactNode }) {
  return (
    <div className="example" id={`example-${number}`}>
      <div className="marker">
        <a href={`#example-${number}`}>Example {number}</a>
        {title && <span className="marker-title">{title}</span>}
      </div>
      {children}
    </div>
  )
}

export function Note({ children, kind = 'note' }: { children: React.ReactNode; kind?: 'note' | 'warning' | 'issue' }) {
  return (
    <div className={`note note-${kind}`} role="note">
      <span className="marker">{kind === 'note' ? 'Note' : kind === 'warning' ? 'Warning' : 'Issue'}</span>
      {children}
    </div>
  )
}

export function Rfc({ children }: { children: string }) {
  return <em className="rfc2119">{children}</em>
}
