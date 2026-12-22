import { author, github } from '@/content/site'

export function SiteFooter() {
  return (
    <footer className="band ink foot">
      <div className="in">
        <p className="credit">Created by {author.name}</p>
        <div className="actions">
          <a className="button" href={author.url} target="_blank" rel="noopener noreferrer">
            {author.handle} on X
          </a>
          <a className="button quiet" href={github} target="_blank" rel="noopener noreferrer">
            Code on GitHub
          </a>
        </div>
      </div>
    </footer>
  )
}
