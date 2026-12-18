import { StandingsTable } from '../components/StandingsTable'
import { PageWatermark } from '../components/PageWatermark'

export function StandingsPage() {
  return (
    <div className="page">
      <PageWatermark logos={['/favicon/favicon-96x96.png']} />
      <StandingsTable />
    </div>
  )
}

export default StandingsPage
