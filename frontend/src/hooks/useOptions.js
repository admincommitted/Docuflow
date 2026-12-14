import { useEffect, useState } from 'react'
import { notify } from '@/components/ui/notify'
import { fetchOptions } from '@/services/lookupsApi'
import { errorMessage } from '@/utils/axiosInstance'

/** Dropdown options from /api/lookups: 'clients' | 'users' | 'cargo-types' */
export function useOptions(kind) {
  const [options, setOptions] = useState([])
  useEffect(() => {
    const load = async () => {
      try {
        setOptions(await fetchOptions(kind))
      } catch (error) {
        notify.error('List not loaded', { description: errorMessage(error) })
      }
    }
    load()
  }, [kind])
  return options
}
