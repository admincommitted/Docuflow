import { useState } from 'react'
import { KeyRound, LoaderCircle } from 'lucide-react'
import { notify } from '@/components/ui/notify'
import { Button, Label, PasswordInput } from '@/components/ui'
import { errorMessage } from '@/utils/axiosInstance'
import { changePassword } from './profileApi'

const MIN_LENGTH = 6
const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' }

const FIELDS = [
  { name: 'currentPassword', label: 'Current password', autoComplete: 'current-password' },
  { name: 'newPassword', label: 'New password', autoComplete: 'new-password' },
  { name: 'confirmPassword', label: 'Confirm new password', autoComplete: 'new-password' },
]

export default function ChangePassword() {
  const [values, setValues] = useState(EMPTY)
  const [saving, setSaving] = useState(false)

  const mismatch = values.confirmPassword && values.newPassword !== values.confirmPassword
  const tooShort = values.newPassword && values.newPassword.length < MIN_LENGTH

  async function submit(event) {
    event.preventDefault()
    if (mismatch || tooShort) return
    setSaving(true)
    try {
      await changePassword({ currentPassword: values.currentPassword, newPassword: values.newPassword })
      notify.success('Password changed', { description: 'Use the new password next time you sign in' })
      setValues(EMPTY)
    } catch (error) {
      notify.error('Password not changed', { description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="tw:flex tw:max-w-xs tw:flex-col tw:gap-2">
      {FIELDS.map(({ name, label, autoComplete }) => (
        <div key={name} className="tw:flex tw:flex-col tw:gap-1">
          <Label htmlFor={name} required>
            {label}
          </Label>
          <PasswordInput
            id={name}
            autoComplete={autoComplete}

            value={values[name]}
            onChange={(event) => setValues((current) => ({ ...current, [name]: event.target.value }))}
            aria-invalid={(name === 'confirmPassword' && mismatch) || (name === 'newPassword' && tooShort) || undefined}
            required
          />
        </div>
      ))}
      {(mismatch || tooShort) && (
        <p className="tw:text-xs tw:text-destructive">
          {tooShort ? `New password needs at least ${MIN_LENGTH} characters` : 'The two new passwords are not the same'}
        </p>
      )}
      <Button type="submit" variant="default" className="tw:w-fit" disabled={saving || mismatch || tooShort}>
        {saving ? <LoaderCircle className="tw:animate-spin" /> : <KeyRound />}
        Change password
      </Button>
    </form>
  )
}
