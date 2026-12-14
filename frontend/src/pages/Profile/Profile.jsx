import { KeyRound, Palette, UserRound } from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui'
import AppearanceSettings from './AppearanceSettings'
import ChangePassword from './ChangePassword'
import ProfileInfo from './ProfileInfo'

const TABS = [
  { value: 'profile', label: 'Profile', icon: UserRound, content: <ProfileInfo /> },
  { value: 'appearance', label: 'Appearance', icon: Palette, content: <AppearanceSettings /> },
  { value: 'password', label: 'Password', icon: KeyRound, content: <ChangePassword /> },
]

export default function Profile() {
  return (
    <Tabs defaultValue="profile" className="tw:w-full tw:gap-2 tw:[&>[data-slot=tabs-content]]:max-w-4xl">
      <SectionStrip icon={UserRound} title="Profile & Settings" info="Your details, password and appearance">
        <TabsList>
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value}>
              <Icon /> {label}
            </TabsTrigger>
          ))}
        </TabsList>
      </SectionStrip>
      {TABS.map(({ value, content }) => (
        <TabsContent
          key={value}
          value={value}
          className="tw:rounded-lg tw:border tw:border-border tw:bg-card tw:p-3 tw:md:p-4"
        >
          {content}
        </TabsContent>
      ))}
    </Tabs>
  )
}
