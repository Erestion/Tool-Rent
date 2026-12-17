import { Link, useNavigate } from 'react-router-dom'
import AuthForm from '../components/AuthForm'
import { useAuth } from '../auth'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  return (
    <>
      <AuthForm
        title="Вхід"
        submitLabel="Увійти"
        fields={[
          { name: 'email', label: 'E-mail', type: 'email', autoComplete: 'email' },
          { name: 'password', label: 'Пароль', type: 'password', autoComplete: 'current-password' },
        ]}
        validate={(v) => {
          const e: Record<string, string> = {}
          if (!(v.email ?? '').trim()) e.email = 'Вкажіть e-mail'
          if (!v.password) e.password = 'Вкажіть пароль'
          return e
        }}
        onSubmit={async (v) => {
          await login(v.email.trim(), v.password)
          navigate('/')
        }}
      />
      <p className="center muted">Немає акаунта? <Link to="/register">Зареєструватися</Link></p>
    </>
  )
}
