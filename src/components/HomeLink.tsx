import './home-link.css'

/**
 * Retour au menu principal (lanceur d'outils, page index.html à la racine
 * du site). Même pastille que dans les autres outils (public/outils/).
 */
export function HomeLink({ compact = false }: { compact?: boolean }) {
  return (
    <a
      className={`home-link ${compact ? 'is-compact' : ''}`}
      href={import.meta.env.BASE_URL}
      title="Retour au menu principal"
      aria-label={compact ? 'Retour au menu principal' : undefined}
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 18l-6-6 6-6" />
      </svg>
      {!compact && <span>Menu principal</span>}
      {compact && (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      )}
    </a>
  )
}
