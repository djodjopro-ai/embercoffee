import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import sharp from 'sharp';

const API_KEY = process.env.KIE_API_KEY;
const CREATE_URL = 'https://api.kie.ai/api/v1/jobs/createTask';
const STATUS_URL = 'https://api.kie.ai/api/v1/jobs/recordInfo';

const HEADERS = {
  'Authorization': `Bearer ${API_KEY}`,
  'Content-Type': 'application/json',
};

const IMAGE_PROMPTS = [
  {
    name: 'hero',
    prompt: 'Close-up of artisan hands carefully cupping freshly picked red coffee cherries, warm golden hour sunlight streaming through fingers, shallow depth of field, lush green coffee plants softly blurred in background, Pacific Northwest morning light quality, rich earthy tones, photorealistic',
    aspect_ratio: '16:9',
    resolution: '2K',
  },
  {
    name: 'origin-farm',
    prompt: 'Panoramic view of Ethiopian coffee farm at sunrise, rolling green hills covered in coffee cherry trees, morning mist drifting between rows, a single farmer walking a path, warm golden light breaking through clouds, lush tropical vegetation, documentary photography style, photorealistic',
    aspect_ratio: '16:9',
    resolution: '2K',
  },
  {
    name: 'origin-import',
    prompt: 'Stacked burlap coffee bags with origin stamps on a weathered shipping dock, morning fog rolling in from harbor, industrial port cranes silhouetted in background, warm amber dawn light, textured and tactile feeling, cinematic composition, photorealistic',
    aspect_ratio: '16:9',
    resolution: '2K',
  },
  {
    name: 'origin-roast',
    prompt: 'Extreme close-up macro shot of glossy coffee beans tumbling inside a copper roasting drum, warm amber and deep brown tones, visible heat shimmer, dramatic side lighting creating deep shadows and highlights on each bean, artisan craft aesthetic, photorealistic',
    aspect_ratio: '16:9',
    resolution: '2K',
  },
  {
    name: 'origin-brew',
    prompt: 'Pour over coffee brewing on a minimalist wooden counter, thin stream of water hitting grounds in a glass Chemex, visible steam rising in warm morning light, simple clean background with exposed brick wall, warm cozy Pacific Northwest cafe atmosphere, photorealistic',
    aspect_ratio: '16:9',
    resolution: '2K',
  },
  {
    name: 'philosophy',
    prompt: 'Wide shot of industrial coffee roastery interior, exposed red brick walls, large copper roasting machines, natural light streaming through floor-to-ceiling warehouse windows, concrete floors, hanging Edison bulbs, green plants on shelves, warm inviting atmosphere, Portland Oregon craft aesthetic, photorealistic',
    aspect_ratio: '3:4',
    resolution: '2K',
  },
  {
    name: 'portland-bg',
    prompt: 'Portland Oregon skyline at golden hour with Mount Hood in background, Willamette River reflecting warm sky colors, dramatic clouds with warm amber and soft purple tones, city bridges visible, Pacific Northwest moody atmosphere, landscape photography, photorealistic',
    aspect_ratio: '16:9',
    resolution: '2K',
  },
  {
    name: 'portland-mid',
    prompt: 'Modern industrial coffee roastery interior with large windows overlooking a tree-lined Portland street, exposed wooden beams, copper pipes, a large roasting machine centered, warm natural light, concrete and wood materials, minimal and clean, photorealistic',
    aspect_ratio: '16:9',
    resolution: '2K',
  },
  {
    name: 'portland-fg',
    prompt: 'Ceramic coffee cup on a wooden table, rich dark coffee inside, delicate wisps of steam rising, extremely shallow depth of field with everything behind the cup blurred into warm bokeh, morning light from the side, cozy and intimate, photorealistic',
    aspect_ratio: '16:9',
    resolution: '2K',
  },
];

const VIDEO_PROMPTS = [
  {
    name: 'hero-video',
    prompt: 'Slow motion close-up of rich dark coffee being poured from a ceramic pitcher, amber and deep brown liquid catching warm golden light, steam rising gently, smooth flowing motion, warm color temperature, cinematic shallow depth of field, dark background',
    duration: '5',
    aspect_ratio: '16:9',
  },
  {
    name: 'roast-video',
    prompt: 'Coffee beans tumbling slowly in a copper roasting drum, rising steam and warm amber light, industrial roastery setting, beans gradually darkening from green to rich brown, gentle rotating motion, warm cinematic lighting, close-up macro perspective',
    duration: '10',
    aspect_ratio: '16:9',
  },
];

async function createTask(body) {
  const res = await fetch(CREATE_URL, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (json.code !== 200) throw new Error(`Create failed: ${JSON.stringify(json)}`);
  return json.data.taskId;
}

async function pollTask(taskId, label, maxWait = 600000) {
  const start = Date.now();
  let delay = 3000;
  while (Date.now() - start < maxWait) {
    await new Promise(r => setTimeout(r, delay));
    const res = await fetch(`${STATUS_URL}?taskId=${taskId}`, { headers: HEADERS });
    const json = await res.json();
    const state = json.data?.state;
    const progress = json.data?.progress || 0;
    console.log(`  [${label}] state=${state} progress=${progress}%`);

    if (state === 'success') {
      const result = JSON.parse(json.data.resultJson);
      return result.resultUrls;
    }
    if (state === 'fail') {
      throw new Error(`Task failed: ${json.data.failMsg}`);
    }
    delay = Math.min(delay * 1.3, 10000);
  }
  throw new Error(`Timeout waiting for ${label}`);
}

async function downloadAndOptimize(url, outputPath, maxWidth = 1920) {
  const res = await fetch(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  const optimized = await sharp(buffer)
    .resize({ width: maxWidth, withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  await writeFile(outputPath, optimized);
  const savings = ((1 - optimized.length / buffer.length) * 100).toFixed(0);
  console.log(`  Saved ${outputPath} (${(optimized.length / 1024).toFixed(0)}KB, ${savings}% smaller)`);
}

async function downloadVideo(url, outputPath) {
  const res = await fetch(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  await writeFile(outputPath, buffer);
  console.log(`  Saved ${outputPath} (${(buffer.length / 1024 / 1024).toFixed(1)}MB)`);
}

async function main() {
  await mkdir('images', { recursive: true });
  await mkdir('videos', { recursive: true });

  // Generate all images in parallel
  console.log('=== GENERATING IMAGES ===');
  const imageTasks = [];
  for (const img of IMAGE_PROMPTS) {
    const taskId = await createTask({
      model: 'nano-banana-pro',
      input: {
        prompt: img.prompt,
        aspect_ratio: img.aspect_ratio,
        resolution: img.resolution,
        output_format: 'png',
      },
    });
    console.log(`Created image task: ${img.name} -> ${taskId}`);
    imageTasks.push({ ...img, taskId });
  }

  // Generate videos in parallel
  console.log('\n=== GENERATING VIDEOS ===');
  const videoTasks = [];
  for (const vid of VIDEO_PROMPTS) {
    const taskId = await createTask({
      model: 'kling-2.6/text-to-video',
      input: {
        prompt: vid.prompt,
        sound: false,
        aspect_ratio: vid.aspect_ratio,
        duration: vid.duration,
      },
    });
    console.log(`Created video task: ${vid.name} -> ${taskId}`);
    videoTasks.push({ ...vid, taskId });
  }

  // Poll all images
  console.log('\n=== WAITING FOR IMAGES ===');
  const imageResults = await Promise.allSettled(
    imageTasks.map(async (task) => {
      const urls = await pollTask(task.taskId, task.name);
      const outputPath = join('images', `${task.name}.jpg`);
      await downloadAndOptimize(urls[0], outputPath);
      return { name: task.name, path: outputPath };
    })
  );

  console.log('\n=== IMAGE RESULTS ===');
  for (const r of imageResults) {
    if (r.status === 'fulfilled') {
      console.log(`  OK: ${r.value.name}`);
    } else {
      console.log(`  FAIL: ${r.reason.message}`);
    }
  }

  // Poll all videos
  console.log('\n=== WAITING FOR VIDEOS ===');
  const videoResults = await Promise.allSettled(
    videoTasks.map(async (task) => {
      const urls = await pollTask(task.taskId, task.name, 900000);
      const outputPath = join('videos', `${task.name}.mp4`);
      await downloadVideo(urls[0], outputPath);
      return { name: task.name, path: outputPath };
    })
  );

  console.log('\n=== VIDEO RESULTS ===');
  for (const r of videoResults) {
    if (r.status === 'fulfilled') {
      console.log(`  OK: ${r.value.name}`);
    } else {
      console.log(`  FAIL: ${r.reason.message}`);
    }
  }

  console.log('\n=== DONE ===');
}

main().catch(console.error);
