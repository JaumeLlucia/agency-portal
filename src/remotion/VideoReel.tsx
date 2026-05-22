import {
  AbsoluteFill,
  Audio,
  Img,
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

export interface SfxEntry {
  url: string
  shot_order: number
}

export interface VideoReelProps {
  shots: Shot[]
  voiceover_url: string | null
  music_url?: string | null
  sfx_entries?: SfxEntry[]    // sfx per shot (from sfx_urls[] mapped to shot order)
  logo_url?: string | null
  brand_primary_color?: string | null  // hex e.g. '#C8440A'
  total_duration_frames: number
}

// Crossfade overlap: 10 frames at 30fps = 0.33s dissolve between every cut
const CROSSFADE_FRAMES = 10

// Convert hex color to rgba for the subtle brand toning overlay
function hexToRgba(hex: string, alpha: number): string {
  if (!hex || !hex.startsWith('#')) return `rgba(0,0,0,0)`
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

function TextOverlay({ text }: { text: string }) {
  const frame = useCurrentFrame()
  const opacity = interpolate(frame, [0, 8, 45, 55], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const translateY = interpolate(frame, [0, 8], [16, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 80, pointerEvents: 'none' }}>
      <div style={{
        opacity,
        transform: `translateY(${translateY}px)`,
        background: 'rgba(0,0,0,0.68)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        borderRadius: 14,
        padding: '14px 28px',
        maxWidth: '82%',
        textAlign: 'center',
        color: '#ffffff',
        fontSize: 38,
        fontWeight: 700,
        fontFamily: 'system-ui, -apple-system, sans-serif',
        lineHeight: 1.25,
        letterSpacing: '-0.5px',
        textShadow: '0 1px 4px rgba(0,0,0,0.4)',
      }}>
        {text}
      </div>
    </AbsoluteFill>
  )
}

function LogoBug({ url }: { url: string }) {
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'flex-end', padding: 24, pointerEvents: 'none' }}>
      <Img
        src={url}
        style={{
          width: 72,
          height: 72,
          objectFit: 'contain',
          opacity: 0.30,
          borderRadius: 8,
        }}
      />
    </AbsoluteFill>
  )
}

// A single shot clip with Ken Burns zoom and crossfade in/out at the shot boundaries
function ShotClip({
  shot,
  fps,
  fadeinFrames,
  fadeoutFrames,
}: {
  shot: Shot
  fps: number
  fadeinFrames: number
  fadeoutFrames: number
}) {
  const durationInFrames = Math.round(shot.duration_seconds * fps)
  const frame = useCurrentFrame()

  // Ken Burns: subtle 5% zoom over the shot duration
  const scale = interpolate(frame, [0, durationInFrames], [1.0, 1.05], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  // Crossfade: fade in at start, fade out at end
  const opacity = interpolate(
    frame,
    [0, fadeinFrames, durationInFrames - fadeoutFrames, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  )

  return (
    <AbsoluteFill style={{ opacity }}>
      <AbsoluteFill style={{ transform: `scale(${scale})`, transformOrigin: 'center center' }}>
        <Video
          src={shot.video_url}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          muted
        />
      </AbsoluteFill>
      {shot.text_overlay && <TextOverlay text={shot.text_overlay} />}
    </AbsoluteFill>
  )
}

export function VideoReel({
  shots,
  voiceover_url,
  music_url,
  sfx_entries = [],
  logo_url,
  brand_primary_color,
}: VideoReelProps) {
  const { fps } = useVideoConfig()

  // Build shot layout: each shot starts CROSSFADE_FRAMES early (overlaps previous)
  // so the fade-out of shot N overlaps with the fade-in of shot N+1.
  // This creates a genuine dissolve-style crossfade without extra packages.
  let currentFrame = 0
  const sequencedShots = shots.map((shot, idx) => {
    const durationInFrames = Math.round(shot.duration_seconds * fps)
    // First shot starts at 0, subsequent shots start CROSSFADE_FRAMES before previous ends
    const from = idx === 0 ? 0 : Math.max(0, currentFrame - CROSSFADE_FRAMES)
    currentFrame += durationInFrames
    return {
      ...shot,
      from,
      durationInFrames: durationInFrames + (idx > 0 ? CROSSFADE_FRAMES : 0),
      fadeinFrames: idx === 0 ? 0 : CROSSFADE_FRAMES,
      fadeoutFrames: CROSSFADE_FRAMES,
    }
  })

  const totalFrames = Math.round(shots.reduce((sum, s) => sum + s.duration_seconds * fps, 0))

  // Map SFX entries to frame-accurate start times
  const sfxWithFrames = sfx_entries.map(sfx => {
    const shotIndex = shots.findIndex(s => s.order === sfx.shot_order)
    const startFrame = shotIndex >= 0
      ? sequencedShots[shotIndex].from
      : 0
    return { ...sfx, startFrame }
  })

  const hasMusicAndVoice = !!music_url && !!voiceover_url

  return (
    <AbsoluteFill style={{ background: '#000000' }}>

      {/* Video clips — layered with crossfade overlaps */}
      {sequencedShots.map(shot => (
        <Sequence
          key={shot.order}
          from={shot.from}
          durationInFrames={shot.durationInFrames}
          layout="none"
        >
          <ShotClip
            shot={shot}
            fps={fps}
            fadeinFrames={shot.fadeinFrames}
            fadeoutFrames={shot.fadeoutFrames}
          />
        </Sequence>
      ))}

      {/* Brand color toning overlay — subtle warm/cool tint from primary color */}
      {brand_primary_color && (
        <AbsoluteFill style={{
          background: hexToRgba(brand_primary_color, 0.06),
          mixBlendMode: 'color',
          pointerEvents: 'none',
        }} />
      )}

      {/* Logo bug — bottom-right, 30% opacity, throughout */}
      {logo_url && <LogoBug url={logo_url} />}

      {/* Voiceover — full volume across full reel */}
      {voiceover_url && (
        <Audio src={voiceover_url} volume={1} />
      )}

      {/* Background music — 0.08 when voiceover present (ducked), 0.4 standalone */}
      {music_url && (
        <Audio
          src={music_url}
          volume={hasMusicAndVoice ? 0.08 : 0.40}
          startFrom={0}
          endAt={totalFrames}
        />
      )}

      {/* SFX — each overlaid at its shot's start frame */}
      {sfxWithFrames.map((sfx, i) => (
        <Sequence key={i} from={sfx.startFrame}>
          <Audio src={sfx.url} volume={0.6} />
        </Sequence>
      ))}

    </AbsoluteFill>
  )
}
