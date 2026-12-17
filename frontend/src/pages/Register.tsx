import { Link, useNavigate } from 'react-router-dom'
import AuthForm from '../components/AuthForm'
import { useAuth } from '../auth'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  return (
    <>
      <AuthForm
        title="Реєстрація"
        submitLabel="Зареєструватися"
        fields={[
          { name: 'name', label: "Ім'я", type: 'text', autoComplete: 'name' },
          { name: 'email', label: 'E-mail', type: 'email', autoComplete: 'email' },
          { name: 'password', label: 'Пароль (мінімум 8 символів)', type: 'password', autoComplete: 'new-password' },
        ]}
        validate={(v) => {
          const e: Record<string, string> = {}
          if ((v.name ?? '').trim().length < 2) e.name = "Ім'я має містити щонайменше 2 символи"
          if (!EMAIL_RE.test((v.email ?? '').trim())) e.email = 'Некоректний e-mail'
          if ((v.password ?? '').length < 8) e.password = 'Пароль має містити щонайменше 8 символів'
          return e
        }}
        onSubmit={async (v) => {
          await register(v.name.trim(), v.email.trim(), v.password)
          navigate('/')
        }}
      />
      <p className="center muted">Вже є акаунт? <Link to="/login">Увійти</Link></p>
    </>
  )
}
