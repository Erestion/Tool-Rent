import { useState, type FormEvent } from 'react'
import { ApiError } from '../api'

interface Field {
  name: string
  label: string
  type: string
  autoComplete?: string
}

interface Props {
  title: string
  submitLabel: string
  fields: Field[]
  validate?: (values: Record<string, string>) => Record<string, string>
  onSubmit: (values: Record<string, string>) => Promise<void>
}

export default function AuthForm({ title, submitLabel, fields, validate, onSubmit }: Props) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handle(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const clientErrors = validate?.(values) ?? {}
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length) return
    setBusy(true)
    try {
      await onSubmit(values)
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields ?? {})
        if (!err.fields || !Object.keys(err.fields).length) setFormError(err.message)
      } else {
        setFormError('Не вдалося зʼєднатися з сервером')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card form" onSubmit={handle} noValidate>
      <h1>{title}</h1>
      {fields.map((f) => (
        <label key={f.name}>
          {f.label}
          <input
            name={f.name}
            type={f.type}
            autoComplete={f.autoComplete}
            value={values[f.name] ?? ''}
            onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
            aria-invalid={!!errors[f.name]}
          />
          {errors[f.name] && <span className="error">{errors[f.name]}</span>}
        </label>
      ))}
      {formError && <div className="error form-error">{formError}</div>}
      <button className="btn" disabled={busy}>{busy ? 'Зачекайте…' : submitLabel}</button>
    </form>
  )
}
