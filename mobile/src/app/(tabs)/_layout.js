import { Tabs } from 'expo-router'
import { House, Inbox, LayoutGrid, Package, Warehouse } from 'lucide-react-native'
import FloatingTabBar from '../../components/FloatingTabBar'
import { GridSolid, HomeSolid, InboxSolid, PackageSolid, WarehouseSolid } from '../../components/TabIcons'
import { canOpen, useSessionStore } from '../../store/sessionStore'

// the bar: Home, Jobs, Work, Warehouse, Menu. DSR, Profile and the pages still to come open from Menu (hidden here,
// tabOf: the Menu tab stays lit while they are open). A tab the user has no rights for is not shown (same page keys
// as the web app). backBehavior history: back from DSR / Profile returns to Menu.
export default function TabsLayout() {
  const pages = useSessionStore((state) => state.pages)
  const jobs = canOpen(pages, 'import-operation', 'export-operation')
  const workQueue = canOpen(pages, 'approvals', 'approval-expense', 'approval-bill', 'account-pay', 'billing')
  const warehouse = canOpen(pages, 'warehouse', 'warehouse-be', 'warehouse-manual', 'warehouse-items')

  return (
    <Tabs tabBar={(props) => <FloatingTabBar {...props} />} backBehavior="history" screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabIcon: House, tabIconActive: HomeSolid }} />
      <Tabs.Screen name="jobs" options={{ title: 'Jobs', tabIcon: Package, tabIconActive: PackageSolid, href: jobs ? undefined : null }} />
      <Tabs.Screen
        name="work-queue"
        options={{ title: 'Work', tabIcon: Inbox, tabIconActive: InboxSolid, href: workQueue ? undefined : null }}
      />
      <Tabs.Screen
        name="warehouse"
        options={{ title: 'Warehouse', tabIcon: Warehouse, tabIconActive: WarehouseSolid, href: warehouse ? undefined : null }}
      />
      <Tabs.Screen name="menu" options={{ title: 'Menu', tabIcon: LayoutGrid, tabIconActive: GridSolid }} />
      <Tabs.Screen name="dsr" options={{ title: 'DSR', href: null, tabOf: 'menu' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', href: null, tabOf: 'menu' }} />
    </Tabs>
  )
}
