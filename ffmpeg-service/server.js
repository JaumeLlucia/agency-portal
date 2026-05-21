const http = require('http');
const https = require('https');
const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3000;
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    const file = fs.createWriteStream(dest);
    proto.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        return download(res.headers.location, dest).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} downloading ${url}`));
      }
      res.pipe(file);
      file.on('finish', () => file.close(resolve));
      file.on('error', (e) => { fs.unlink(dest, () => {}); reject(e); });
    }).on('error', (e) => { fs.unlink(dest, () => {}); reject(e); });
  });
}

async function uploadToSupabase(filePath, storagePath) {
  const buf = fs.readFileSync(filePath);
  const urlParsed = new URL(SUPABASE_URL);
  return new Promise((resolve, reject) => {
    const options = {
      hostname: urlParsed.hostname,
      path: `/storage/v1/object/content-videos/${storagePath}`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'video/mp4',
        'x-upsert': 'true',
        'Content-Length': buf.length,
      },
    };
    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', d => body += d);
      res.on('end', () => {
        if (res.statusCode === 200 || res.statusCode === 201) {
          resolve(`${SUPABASE_URL}/storage/v1/object/public/content-videos/${storagePath}`);
        } else {
          reject(new Error(`Upload failed HTTP ${res.statusCode}: ${body.slice(0, 200)}`));
        }
      });
    });
    req.on('error', reject);
    req.write(buf);
    req.end();
  });
}

async function assemble({ item_id, client_id, manifest }) {
  if (!item_id) throw new Error('item_id is required');
  const clips = (manifest && Array.isArray(manifest.clips)) ? manifest.clips : [];
  const voiceover_url = (manifest && manifest.voiceover_url) || '';
  const music_url = (manifest && manifest.music_url) || '';

  if (clips.length === 0) throw new Error('No clips in manifest for item ' + item_id);

  const tmp = path.join(os.tmpdir(), `vasm_${item_id}_${Date.now()}`);
  fs.mkdirSync(tmp, { recursive: true });

  try {
    const sorted = [...clips].sort((a, b) => (a.order || 0) - (b.order || 0));

    for (let i = 0; i < sorted.length; i++) {
      console.log(`[${item_id}] Downloading clip ${i + 1}/${sorted.length}: ${sorted[i].url}`);
      await download(sorted[i].url, `${tmp}/clip${i}.mp4`);
    }

    const concatContent = sorted.map((_, i) => `file '${tmp}/clip${i}.mp4'`).join('\n');
    fs.writeFileSync(`${tmp}/concat.txt`, concatContent);

    // Normalize each clip individually then concat with -c copy.
    // Re-encoding all clips in one pass times out on a small VPS (7+ clips at
    // 1080x1920 exceeds 5 min budget). Per-clip normalization keeps each job
    // small; once all clips share identical codec params, -c copy is safe.
    console.log(`[${item_id}] Normalizing ${sorted.length} clips individually...`);
    for (let i = 0; i < sorted.length; i++) {
      console.log(`[${item_id}] Normalizing clip ${i + 1}/${sorted.length}`);
      execSync(
        `ffmpeg -y -i "${tmp}/clip${i}.mp4" ` +
        `-vf "scale=720:1280:force_original_aspect_ratio=decrease,pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=black" ` +
        `-c:v libx264 -preset ultrafast -crf 28 -pix_fmt yuv420p -r 24 ` +
        `-an "${tmp}/norm${i}.mp4"`,
        { timeout: 120000 }
      );
    }

    const normConcatContent = sorted.map((_, i) => `file '${tmp}/norm${i}.mp4'`).join('\n');
    fs.writeFileSync(`${tmp}/concat.txt`, normConcatContent);

    console.log(`[${item_id}] Concatenating normalized clips...`);
    execSync(
      `ffmpeg -y -f concat -safe 0 -i "${tmp}/concat.txt" -c copy "${tmp}/video.mp4"`,
      { timeout: 60000 }
    );

    let finalFile = `${tmp}/video.mp4`;

    if (voiceover_url) {
      console.log(`[${item_id}] Adding voiceover...`);
      await download(voiceover_url, `${tmp}/vo.mp3`);

      if (music_url) {
        await download(music_url, `${tmp}/music.mp3`);
        execSync(
          `ffmpeg -y -i "${tmp}/video.mp4" -i "${tmp}/vo.mp3" -i "${tmp}/music.mp3" ` +
          `-filter_complex "[1:a]volume=1.0[vo];[2:a]volume=0.15[bg];[vo][bg]amix=inputs=2:duration=first[aout]" ` +
          `-map 0:v -map "[aout]" -c:v copy -c:a aac -ar 44100 -shortest "${tmp}/final.mp4"`,
          { timeout: 300000 }
        );
      } else {
        execSync(
          `ffmpeg -y -i "${tmp}/video.mp4" -i "${tmp}/vo.mp3" ` +
          `-map 0:v -map 1:a -c:v copy -c:a aac -ar 44100 -shortest "${tmp}/final.mp4"`,
          { timeout: 300000 }
        );
      }
      finalFile = `${tmp}/final.mp4`;
    }

    console.log(`[${item_id}] Uploading to Supabase...`);
    const videoUrl = await uploadToSupabase(finalFile, `reels/${item_id}.mp4`);
    console.log(`[${item_id}] Complete: ${videoUrl}`);
    return { success: true, video_url: videoUrl };

  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') {
    res.writeHead(200);
    return res.end('ok');
  }

  if (req.method !== 'POST' || req.url !== '/assemble') {
    res.writeHead(404);
    return res.end('not found');
  }

  let body = '';
  req.on('data', d => body += d);
  req.on('end', () => {
    let payload;
    try { payload = JSON.parse(body); } catch {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ success: false, error: 'Invalid JSON body' }));
    }
    assemble(payload)
      .then(result => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      })
      .catch(err => {
        console.error('[ffmpeg-service] Error:', err.message);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      });
  });
});

server.listen(PORT, () => {
  console.log(`FFmpeg assembly service ready on port ${PORT}`);
  if (!SUPABASE_URL) console.warn('WARNING: NEXT_PUBLIC_SUPABASE_URL not set');
  if (!SUPABASE_KEY) console.warn('WARNING: SUPABASE_SERVICE_ROLE_KEY not set');
});
