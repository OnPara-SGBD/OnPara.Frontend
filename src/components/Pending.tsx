/**
 * Marca una part de la pantalla que encara s'ha de fer, amb els requeriments que
 * li toquen (docs/requeriments.md al backend). Esborra-la quan la implementis.
 */
export function Pending({ items }: { items: { text: string; req: string }[] }) {
  return (
    <section className="pending" aria-label="Pendent d'implementar">
      <p className="pending__label">Pendent d'implementar</p>
      <ul className="pending__list">
        {items.map((item) => (
          <li key={item.text}>
            <span>{item.text}</span>
            <span className="pending__req mono">{item.req}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
