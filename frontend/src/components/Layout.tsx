import { Link, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  return (
    <>
      <header className="header">
        <Link to="/" className="logo">ToolRent</Link>
        <nav>
          {user ? (
            <>
              <Link to="/my-tools">Мої оголошення</Link>
              <Link to="/tools/new" className="btn">Додати оголошення</Link>
              <span className="muted">{user.name}</span>
              <button
                className="btn btn-link"
                onClick={async () => {
                  await logout()
                  navigate('/')
                }}
              >
                Вийти
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Увійти</Link>
              <Link to="/register" className="btn">Реєстрація</Link>
            </>
          )}
        </nav>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  )
}
