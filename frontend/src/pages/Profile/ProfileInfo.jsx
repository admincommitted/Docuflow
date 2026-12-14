import { useEffect, useState } from 'react'
import { BadgeCheck, Briefcase, Building2, Mail, Phone, UserRound, Users } from 'lucide-react'
import { notify } from '@/components/ui/notify'
import { Badge } from '@/components/ui'
import PageLoader from '@/components/common/PageLoader'
import { errorMessage } from '@/utils/axiosInstance'
import { fetchProfile } from './profileApi'

const FIELDS = [
  { key: 'email', label: 'Email', icon: Mail },
  { key: 'mobile', label: 'Mobile', icon: Phone },
  { key: 'branch', label: 'Branch', icon: Building2 },
  { key: 'department', label: 'Department', icon: Briefcase },
  { key: 'designation', label: 'Designation', icon: BadgeCheck },
  { key: 'reportingPerson1', label: 'Reports to', icon: Users },
  { key: 'reportingPerson2', label: 'Second reporting', icon: Users },
]

export default function ProfileInfo() {
  const [profile, setProfile] = useState(null)

  useEffect(() => {
    async function load() {
      try {
        setProfile(await fetchProfile())
      } catch (error) {
        notify.error('Profile not loaded', { description: errorMessage(error) })
      }
    }
    load()
  }, [])

  if (!profile) return <PageLoader />

  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:items-center tw:gap-3">
        <span className="tw:flex tw:size-9 tw:items-center tw:justify-center tw:rounded-md tw:bg-primary tw:text-white">
          <UserRound className="tw:size-4" />
        </span>
        <div className="tw:min-w-0">
          <div className="tw:truncate tw:text-[14px] tw:font-semibold tw:text-foreground">{profile.name}</div>
          <div className="tw:flex tw:flex-wrap tw:gap-1 tw:pt-0.5">
            {profile.roles?.map((role) => (
              <Badge key={role} variant="info">
                {role}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      <dl className="tw:grid tw:grid-cols-1 tw:gap-1.5 tw:sm:grid-cols-2">
        {FIELDS.map(({ key, label, icon: Icon }) => (
          <div
            key={key}
            className="tw:flex tw:items-center tw:gap-2 tw:rounded-md tw:border tw:border-border tw:px-2.5 tw:py-1.5"
          >
            <Icon className="tw:size-3.5 tw:shrink-0 tw:text-muted-foreground" />
            <dt className="tw:w-28 tw:shrink-0 tw:text-[11px] tw:text-muted-foreground">{label}</dt>
            <dd className="tw:min-w-0 tw:truncate tw:text-[12px] tw:font-medium tw:text-foreground">
              {profile[key] || '—'}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
