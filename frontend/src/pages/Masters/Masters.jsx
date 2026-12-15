import { Navigate, useParams } from 'react-router-dom'
import { useAuthStore } from '@/store'
import { PAGES } from '@/routes/pages'
import AgentMaster from './AgentMaster'
import BranchMaster from './BranchMaster'
import CompanyDocs from './CompanyDocs'
import DepartmentMaster from './DepartmentMaster'
import EmailMaster from './EmailMaster'
import QuotationMaster from './QuotationMaster'
import SimpleMasterPage from './SimpleMasters'
import UserMaster from './UserMaster'

// /masters/:kind - one page per entry of the Masters sub-menu; pages: the keys that open it
const MASTER_PAGES = {
  branch: { pages: [PAGES.masterBranch, PAGES.masterBranchReport], element: <BranchMaster /> },
  department: { pages: [PAGES.masterDepartment, PAGES.masterDepartmentReport], element: <DepartmentMaster /> },
  agents: { pages: [PAGES.masterAgent, PAGES.masterAgentReport], element: <AgentMaster /> },
  users: {
    pages: [PAGES.masterUser, PAGES.masterUserReport, PAGES.masterUserPermission],
    element: <UserMaster />,
  },
  'email-notification': { pages: [PAGES.masterEmail, PAGES.masterEmailReport], element: <EmailMaster /> },
  'cargo-type': { pages: [PAGES.masterCargoType], element: <SimpleMasterPage masterKey="cargoTypes" /> },
  charges: { pages: [PAGES.masterCharges], element: <SimpleMasterPage masterKey="charges" /> },
  status: { pages: [PAGES.masterStatus], element: <SimpleMasterPage masterKey="statusSteps" /> },
  quotations: { pages: [PAGES.masterQuotation, PAGES.masterQuotationReport], element: <QuotationMaster /> },
  'company-docs': { pages: [PAGES.masterCompanyDocs, PAGES.masterCompanyDocsReport], element: <CompanyDocs /> },
}

export default function Masters() {
  const { kind } = useParams()
  const pages = useAuthStore((state) => state.pages)
  const open = Object.entries(MASTER_PAGES).filter(([, master]) => master.pages.some((key) => pages.includes(key)))
  const master = open.find(([slug]) => slug === kind)
  if (!master) return open.length ? <Navigate to={`/masters/${open[0][0]}`} replace /> : <Navigate to="/" replace />
  return (
    <div key={kind} className="tw:contents">
      {master[1].element}
    </div>
  )
}
