// eslint-disable-next-line @typescript-eslint/no-explicit-any
import { Composition } from 'remotion'
import { VideoReel } from './VideoReel'

/**
 * Remotion Root — registers all compositions.
 *
 * To render from CLI:
 *   npx remotion render src/remotion/index.ts VideoReel out/video.mp4
 *     --props='{"shots":[...],"voiceover_url":"...","total_duration_frames":900}'
 *
 * The n8n Railway workflow reads the assembly_manifest from Supabase,
 * builds the props JSON, and runs this render command.
 */
export function RemotionRoot() {
  return (
    <>
      <Composition
        id="VideoReel"
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        component={VideoReel as any}
        durationInFrames={900}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          shots: [],
          voiceover_url: null,
          music_url: null,
          sfx_entries: [],
          logo_url: null,
          brand_primary_color: null,
          total_duration_frames: 900,
        }}
        calculateMetadata={async ({ props }: { props: any }) => {
          const totalSeconds = (props.shots ?? []).reduce(
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (sum: number, s: any) => sum + (s.duration_seconds ?? 5),
            0
          )
          return { durationInFrames: Math.max(Math.round(totalSeconds * 30), 30) }
        }}
      />
    </>
  )
}