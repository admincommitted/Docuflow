import { useCallback, useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { BadgeCheck } from 'lucide-react'
import SectionStrip from '@/components/common/SectionStrip'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui'
import { PAGES } from '@/routes/pages'
import { useAuthStore } from '@/store'
import { fetchApprovalCounts } from './approvalsApi'
import AccountsTab from './AccountsTab'
import BillingTab from './BillingTab'
import BillsTab from './BillsTab'
import ExpensesTab from './ExpensesTab'

// Work Queue (old Expense Approval Pending / Approved / Rejected + Bill Approval Pending / Approved / Revised / Bulk +
// Break bulk bill approval + Account Expense Shipment / Expense History + Billing Unbilled Docket / Bulk / Close Work):
// one page, a tab per kind, shown only with its page key. The tab is in the address (/approvals/accounts).
const TABS = [
  { value: 'expenses', label: 'Expenses', page: PAGES.approvalExpense, countKeys: ['expenses'], Element: ExpensesTab },
  { value: 'bills', label: 'Bills', page: PAGES.approvalBill, countKeys: ['bills', 'consoleBills'], Element: BillsTab },
  { value: 'accounts', label: 'Accounts', page: PAGES.accountPay, countKeys: ['accounts'], Element: AccountsTab },
  { value: 'billing', label: 'Billing', page: PAGES.billing, countKeys: ['billing'], Element: BillingTab },
]

export default function ApprovalsPage() {
  const { tab } = useParams()
  const navigate = useNavigate()
  const pages = useAuthStore((state) => state.pages)
  const [counts, setCounts] = useState({})
  const allowed = TABS.filter((item) => pages.includes(item.page))
  const current = allowed.find((item) => item.value === tab)

  const loadCounts = useCallback(async () => {
    try {
      setCounts(await fetchApprovalCounts())
    } catch {
      setCounts({})
    }
  }, [])

  useEffect(() => {
    loadCounts()
  }, [loadCounts])

  if (!current)
    return allowed.length ? <Navigate to={`/approvals/${allowed[0].value}`} replace /> : <Navigate to="/" replace />

  const { Element } = current
  return (
    <div className="tw:flex tw:min-h-0 tw:w-full tw:flex-1 tw:flex-col tw:gap-2">
      <SectionStrip icon={BadgeCheck} title="Work Queue" info="Approvals, payments and billing">
        <Tabs value={current.value} onValueChange={(value) => navigate(`/approvals/${value}`)}>
          <TabsList>
            {allowed.map((item) => {
              const count = item.countKeys.reduce((sum, key) => sum + (counts[key] || 0), 0)
              return (
                <TabsTrigger key={item.value} value={item.value}>
                  {item.label}
                  {count > 0 && <span className="tw:opacity-70">{count}</span>}
                </TabsTrigger>
              )
            })}
          </TabsList>
        </Tabs>
      </SectionStrip>
      <div key={current.value} className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-2">
        <Element onChanged={loadCounts} />
      </div>
    </div>
  )
}
