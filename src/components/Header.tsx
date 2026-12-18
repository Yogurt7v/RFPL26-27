import { Link } from 'react-router-dom'

export function Header() {
  return (
    <header className="header">
      <Link to="/" className="header__logo">
        <img loading="lazy" decoding="async" src="/favicon/favicon-96x96.png" alt="Рпл" className="header__logo-img" />
        <span>Рпл Прогнозы</span>
      </Link>
      <span className="header__season">26/27</span>
    </header>
  )
}
