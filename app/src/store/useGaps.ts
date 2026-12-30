import { useEffect, useMemo } from 'react'
import { useApp } from './state'
import { gapRows, gapTotals } from './gaps'
import { folderUpdates } from './folderUpdates'

/** The gaps of the selected cycle with their actions; the shared file is read when the page opens and after each refresh. */
export function useGaps() {
  const { snap, cycleId, gaps, loadGaps, lastSync } = useApp()
  useEffect(() => { void loadGaps(5000) }, [loadGaps, lastSync])
  const rows = useMemo(() => gapRows(snap!, cycleId!, gaps), [snap, cycleId, gaps])
  return { rows, totals: useMemo(() => gapTotals(rows), [rows]), ready: !!gaps }
}
/** The focal points' files nobody has reviewed yet, from the last shared reading of their folder; null when it was never read. */
export function useWaitingFiles() {
  const { snap, cycleId, intake, loadIntake, user } = useApp()
  useEffect(() => { void loadIntake(60000) }, [loadIntake])
  return useMemo(() => folderUpdates(snap!, cycleId!, intake, user!.id), [snap, cycleId, intake, user])
}
