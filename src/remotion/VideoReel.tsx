import {
  AbsoluteFill,
  Audio,
  Sequence,
  Video,
  useVideoConfig,
  interpolate,
  useCurrentFrame,
} from 'remotion'

export interface Shot {
  order: number
  duration_seconds: number
  text_overlay: string | null
  video_url: string
}

export interface VideoReelProps {
  shots: Shot[]
  voiceover_url: string | null
  total_duration_frames: number
}

function TextOverlay({ text }: { text: string }) {
  const frame = useCurrentFrame()
  const opacity = interpolate(frame, [0, 10, 50, 60], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const translateY = interpolate(frame, [0, 10], [20, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 80 }}>
      <div style={{
        opacity,
        transform: `translateY(${translateY}px)`,
        background: 'rgba(0,0,0,0.65)',
        backdropFilter: 'blur(8px)',
        borderRadius: 12,
        padding: '12px 24px',
        maxWidth: '80%',
        textAlign: 'center',
        color: '#ffffff',
        fontSize: 36,
        fontWeight: 700,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        lineHeight: 1.3,
        letterSpacing: '-0.5px',
      }}>
        {text}
      </div>
    </AbsoluteFill>
  )
}

function ShotClip({ shot, fps }: { shot: Shot; fps: number }) {
  const durationInFrames = Math.round(shot.duration_seconds * fps)
  const frame = useCurrentFrame()

  // Subtle Ken Burns zoom
  const scale = interpolate(frame, [0, durationInFrames], [1, 1.05], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${scale})`, transformOrigin: 'center center' }}>
        <Video
          src={shot.video_url}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </AbsoluteFill>
      {shot.text_overlay && <TextOverlay text={shot.text_overlay} />}
    </AbsoluteFill>
  )
}

export function VideoReel({ shots, voiceover_url }: VideoReelProps) {
  const { fps } = useVideoConfig()

  // Calculate cumulative start frames for each shot
  let currentFrame = 0
  const sequencedShots = shots.map(shot => {
    const from = currentFrame
    const durationInFrames = Math.round(shot.duration_seconds * fps)
    currentFrame += durationInFrames
    return { ...shot, from, durationInFrames }
  })

  return (
    <AbsoluteFill style={{ background: '#000' }}>
      {/* Video clips */}
      {sequencedShots.map(shot => (
        <Sequence
          key={shot.order}
          from={shot.from}
          durationInFrames={shot.durationInFrames}
        >
          <ShotClip shot={shot} fps={fps} />
        </Sequence>
      ))}

      {/* Voiceover audio across full duration */}
      {voiceover_url && (
        <Audio src={voiceover_url} volume={1} />
      )}
    </AbsoluteFill>
  )
}