import { Mail, MessageCircle, Palette, Settings, SlidersHorizontal, UserRound } from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import { Section, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui'
import { useAuthStore } from '@/store'
import AppearanceSettings from './AppearanceSettings'
import AppSwitches from './AppSwitches'
import ChangePassword from './ChangePassword'
import MailboxSettings from './MailboxSettings'
import ProfileInfo from './ProfileInfo'
import SettingsSection from './SettingsSection'
import WhatsappSettings from './WhatsappSettings'

// company settings (mailboxes, WhatsApp, switches) are for these roles only; the server checks the same
const ADMIN_ROLES = ['ADMIN', 'DIRECTOR']

// the Settings tab, top to bottom; ?section=<id> opens that one (the WhatsApp share box links to it)
const SECTIONS = [
  { id: 'appearance', icon: Palette, title: 'Appearance', info: 'Theme, colours, font', body: <AppearanceSettings /> },
  {
    id: 'email',
    icon: Mail,
    title: 'E-mail',
    info: 'Company mailboxes for shipment conversations',
    body: <MailboxSettings />,
    adminOnly: true,
  },
  {
    id: 'whatsapp',
    icon: MessageCircle,
    title: 'WhatsApp',
    info: 'The company number that sends documents',
    body: <WhatsappSettings />,
    adminOnly: true,
  },
  {
    id: 'switches',
    icon: SlidersHorizontal,
    title: 'Switches',
    info: 'Turn company features on / off',
    body: <AppSwitches />,
    adminOnly: true,
  },
]

const TAB_CLASS = 'tw:flex tw:flex-col tw:gap-2'

/** Two tabs: Profile (details, password) and Settings (appearance; for admins also e-mail, WhatsApp, switches). */
export default function Profile() {
  const roles = useAuthStore((state) => state.user?.roles) || []
  const isAdmin = roles.some((role) => ADMIN_ROLES.includes(role))
  const sections = SECTIONS.filter((section) => !section.adminOnly || isAdmin)
  const params = new URLSearchParams(window.location.search)
  // old links (?tab=whatsapp / email / appearance) open that section of Settings
  const asked = params.get('section') || (params.get('tab') !== 'profile' && params.get('tab')) || ''
  const openSection = sections.some((section) => section.id === asked) ? asked : 'appearance'
  const firstTab =
    params.get('tab') && params.get('tab') !== 'profile' ? 'settings' : params.get('section') ? 'settings' : 'profile'

  return (
    <Tabs defaultValue={firstTab} className="tw:w-full tw:gap-2 tw:[&>[data-slot=tabs-content]]:max-w-4xl">
      <SectionStrip icon={UserRound} title="Profile & Settings" info="Your details and password; app settings">
        <TabsList>
          <TabsTrigger value="profile">
            <UserRound /> Profile
          </TabsTrigger>
          <TabsTrigger value="settings">
            <Settings /> Settings
          </TabsTrigger>
        </TabsList>
      </SectionStrip>
      <TabsContent value="profile" className={TAB_CLASS}>
        <Section title="My details">
          <ProfileInfo />
        </Section>
        <Section title="Password">
          <ChangePassword />
        </Section>
      </TabsContent>
      <TabsContent value="settings" className={TAB_CLASS}>
        {sections.map(({ id, icon, title, info, body }) => (
          <SettingsSection key={id} icon={icon} title={title} info={info} defaultOpen={id === openSection}>
            {body}
          </SettingsSection>
        ))}
      </TabsContent>
    </Tabs>
  )
}
