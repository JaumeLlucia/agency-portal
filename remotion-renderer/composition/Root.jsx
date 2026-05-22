const { Composition } = require('remotion')
const React = require('react')
const { VideoReel } = require('./VideoReel')

function RemotionRoot() {
  return React.createElement(React.Fragment, null,
    React.createElement(Composition, {
      id: 'VideoReel',
      component: VideoReel,
      durationInFrames: 900,
      fps: 30,
      width: 1080,
      height: 1920,
      defaultProps: {
        shots: [],
        voiceover_url: null,
        music_url: null,
        sfx_entries: [],
        logo_url: null,
        brand_primary_color: null,
        total_duration_frames: 900,
      },
      calculateMetadata: async ({ props }) => {
        const totalSeconds = (props.shots ?? []).reduce(
          (sum, s) => sum + (s.duration_seconds ?? 5), 0
        )
        return { durationInFrames: Math.max(Math.round(totalSeconds * 30), 30) }
      },
    })
  )
}

module.exports = { RemotionRoot }
