// Standalone JSX version of VideoReel for the Docker renderer service.
// Mirrors src/remotion/VideoReel.tsx — keep in sync when updating.
const {
  AbsoluteFill, Audio, Img, Sequence, Video,
  useVideoConfig, interpolate, useCurrentFrame,
} = require('remotion')
const React = require('react')

const CROSSFADE_FRAMES = 10

function hexToRgba(hex, alpha) {
  if (!hex || !hex.startsWith('#')) return `rgba(0,0,0,0)`
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

function TextOverlay({ text }) {
  const frame = useCurrentFrame()
  const opacity = interpolate(frame, [0, 8, 45, 55], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  })
  const translateY = interpolate(frame, [0, 8], [16, 0], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  })
  return React.createElement(AbsoluteFill, {
    style: { justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 80, pointerEvents: 'none' },
  }, React.createElement('div', {
    style: {
      opacity, transform: `translateY(${translateY}px)`,
      background: 'rgba(0,0,0,0.68)', backdropFilter: 'blur(10px)',
      borderRadius: 14, padding: '14px 28px', maxWidth: '82%', textAlign: 'center',
      color: '#ffffff', fontSize: 38, fontWeight: 700,
      fontFamily: 'system-ui,-apple-system,sans-serif', lineHeight: 1.25,
      letterSpacing: '-0.5px', textShadow: '0 1px 4px rgba(0,0,0,0.4)',
    },
  }, text))
}

function LogoBug({ url }) {
  return React.createElement(AbsoluteFill, {
    style: { justifyContent: 'flex-end', alignItems: 'flex-end', padding: 24, pointerEvents: 'none' },
  }, React.createElement(Img, {
    src: url, style: { width: 72, height: 72, objectFit: 'contain', opacity: 0.30, borderRadius: 8 },
  }))
}

function ShotClip({ shot, fps, fadeinFrames, fadeoutFrames }) {
  const durationInFrames = Math.round(shot.duration_seconds * fps)
  const frame = useCurrentFrame()
  const scale = interpolate(frame, [0, durationInFrames], [1.0, 1.05], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  })
  const opacity = interpolate(
    frame,
    [0, fadeinFrames, durationInFrames - fadeoutFrames, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  )
  return React.createElement(AbsoluteFill, { style: { opacity } },
    React.createElement(AbsoluteFill,
      { style: { transform: `scale(${scale})`, transformOrigin: 'center center' } },
      React.createElement(Video, { src: shot.video_url, style: { width: '100%', height: '100%', objectFit: 'cover' }, muted: true })
    ),
    shot.text_overlay && React.createElement(TextOverlay, { text: shot.text_overlay })
  )
}

function VideoReel({ shots, voiceover_url, music_url, sfx_entries = [], logo_url, brand_primary_color }) {
  const { fps } = useVideoConfig()

  let currentFrame = 0
  const sequencedShots = shots.map((shot, idx) => {
    const durationInFrames = Math.round(shot.duration_seconds * fps)
    const from = idx === 0 ? 0 : Math.max(0, currentFrame - CROSSFADE_FRAMES)
    currentFrame += durationInFrames
    return {
      ...shot, from,
      durationInFrames: durationInFrames + (idx > 0 ? CROSSFADE_FRAMES : 0),
      fadeinFrames: idx === 0 ? 0 : CROSSFADE_FRAMES,
      fadeoutFrames: CROSSFADE_FRAMES,
    }
  })

  const totalFrames = Math.round(shots.reduce((sum, s) => sum + s.duration_seconds * fps, 0))
  const hasMusicAndVoice = !!music_url && !!voiceover_url

  const sfxWithFrames = (sfx_entries || []).map(sfx => {
    const shotIndex = shots.findIndex(s => s.order === sfx.shot_order)
    return { ...sfx, startFrame: shotIndex >= 0 ? sequencedShots[shotIndex].from : 0 }
  })

  return React.createElement(AbsoluteFill, { style: { background: '#000000' } },
    ...sequencedShots.map(shot =>
      React.createElement(Sequence, { key: shot.order, from: shot.from, durationInFrames: shot.durationInFrames, layout: 'none' },
        React.createElement(ShotClip, { shot, fps, fadeinFrames: shot.fadeinFrames, fadeoutFrames: shot.fadeoutFrames })
      )
    ),
    brand_primary_color && React.createElement(AbsoluteFill, {
      style: { background: hexToRgba(brand_primary_color, 0.06), mixBlendMode: 'color', pointerEvents: 'none' }
    }),
    logo_url && React.createElement(LogoBug, { url: logo_url }),
    voiceover_url && React.createElement(Audio, { src: voiceover_url, volume: 1 }),
    music_url && React.createElement(Audio, {
      src: music_url, volume: hasMusicAndVoice ? 0.08 : 0.40, startFrom: 0, endAt: totalFrames
    }),
    ...sfxWithFrames.map((sfx, i) =>
      React.createElement(Sequence, { key: i, from: sfx.startFrame },
        React.createElement(Audio, { src: sfx.url, volume: 0.6 })
      )
    )
  )
}

module.exports = { VideoReel }
