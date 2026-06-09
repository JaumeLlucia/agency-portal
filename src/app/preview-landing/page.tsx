import LandingPageV2 from '@/app/_components/LandingPageV2'

// Preview route — not behind auth. Approve visually, then swap into /
// Once approved: rename LandingPageV2 → LandingPage and delete this file.
export default function PreviewLandingPage() {
  return <LandingPageV2 dashboardUrl={null} />
}
