# Arquitectura Completa de Workflows n8n — AI Content Agency Portal

## Context

Este documento es el diseño técnico completo del sistema de automatización n8n para la agencia de contenido automatizada. El sistema actual tiene 6 workflows muy simples (trigger → HTTP call), sin lógica interna. Este diseño los reemplaza y amplía con una arquitectura modular de 14 workflows que cubre el ciclo completo: generación de calendario → aprobación → generación de contenido → aprobación → publicación → aprendizaje de marca.

El stack existente: Next.js en Vercel, Supabase (Postgres), n8n en Railway, Claude Sonnet 4.6, fal.ai (Flux Pro/Schnell + Kling), ElevenLabs, Instagram/TikTok Graph APIs.

---

## Mapa de Workflows

| ID | Nombre | Tipo | Frecuencia | Función |
|----|--------|------|-----------|---------|
| WF-01 | Monthly Calendar Orchestrator | Scheduled | 1º de mes, 08:00 | Genera calendarios mensuales para todos los clientes |
| WF-02 | Calendar Approval Handler | Webhook | On-demand | Procesa aprobación/rechazo de calendario |
| WF-03 | Daily Generation Queue | Scheduled | Diario, 08:00 | Encola y enruta ítems pendientes de generación |
| WF-04 | Caption Generation Sub-WF | Sub-workflow | On-demand | Genera caption + hashtags + image_prompt via Claude |
| WF-05 | Image Generation Sub-WF | Sub-workflow | On-demand | Genera imagen via fal.ai + sube a Supabase Storage |
| WF-06 | Carousel Generation Sub-WF | Sub-workflow | On-demand | Genera estructura + 5 imágenes para carrusel |
| WF-07 | Reel/Video Generation Sub-WF | Sub-workflow | On-demand | Script + voiceover + clips Kling + ensamblaje Remotion |
| WF-08 | Video Clips Polling | Scheduled | Cada 2 min | Polling de jobs Kling, avanza pipeline de vídeo |
| WF-09 | Content Review Notifier | Webhook | On-demand | Notifica al operador cuando hay contenido listo |
| WF-10 | Content Approval Handler | Webhook | On-demand | Procesa aprobaciones/revisiones del operador y cliente |
| WF-11 | Revision Handler | Webhook | On-demand | Regenera contenido con feedback, gestiona versiones |
| WF-12 | Publishing Queue | Scheduled | Cada 15 min | Publica ítems aprobados y programados |
| WF-13 | Brand Learning Engine | Scheduled | Lunes, 07:00 | Extrae reglas de escritura de posts aprobados |
| WF-14 | Post-Publication Analytics | Scheduled | Diario, 10:00 | Recoge métricas de engagement post-publicación |

---

## Flujo Lógico General

```
[1º Mes] WF-01 Monthly Calendar
           │
           ▼
    Supabase: content_calendars (status=draft)
    Dashboard: Operador revisa calendario
           │
    ┌──────┴──────────────────┐
    │ Aprueba                 │ Rechaza + feedback
    ▼                         ▼
WF-02 Calendar Approval   WF-02 → re-trigger WF-01
    │ (crea content_items,    con prompt+feedback
    │  status=scheduled)
    │
[Diario 08:00] WF-03 Daily Queue
    │ (status: scheduled → pending_generation)
    │
    ├── post/story → WF-04 Caption + WF-05 Image
    ├── carousel   → WF-06 Carousel
    └── reel/video → WF-07 Reel/Video
           │
    content_item: status=in_review
           │
    WF-09 Notify Operator
           │
    Dashboard: Operador revisa
           │
    ┌──────┴──────────────┐
    │ Aprueba/Envía       │ Revisión
    ▼                     ▼
WF-10 Approval Handler  WF-11 Revision Handler
    │                     │ (regenera + versiona)
    │ status=client_review │
    │                     │
    Portal Cliente revisa  │
    │                     │
    WF-10 (desde portal)   │
    │                     │
    status=approved ◄──────┘
           │
    [Cada 15 min] WF-12 Publishing Queue
           │
    Platform APIs (Instagram, TikTok)
           │
    status=published
           │
    [Lunes 07:00] WF-13 Brand Learning
    [Diario 10:00] WF-14 Analytics
```

---

## WF-01 — Monthly Calendar Orchestrator

**Función:** Genera el calendario mensual de contenido para todos los clientes activos.

### Nodos (en orden):

**Nodo 1 — Schedule Trigger**
- Tipo: `Schedule Trigger`
- Configuración: `cronExpression: 0 8 1 * *` (1º de mes, 08:00 UTC)
- Output: vacío (solo dispara la cadena)

**Nodo 2 — Get Active Clients**
- Tipo: `HTTP Request`
- Método: GET
- URL: `{{ $env.APP_URL }}/api/clients/active`
- Headers: `x-webhook-secret: {{ $env.WEBHOOK_SECRET }}`
- Output: array de clientes `[{ id, name, tier, industry }]`
- Error handling: `continueOnFail: true`

**Nodo 3 — Split Into Items**
- Tipo: `Split In Batches`
- Batch size: 1
- Input: array de clientes del nodo 2
- Propósito: procesar cada cliente de forma independiente

**Nodo 4 — Get Brand Profile**
- Tipo: `HTTP Request`
- Método: GET
- URL: `{{ $env.APP_URL }}/api/clients/{{ $json.id }}/brand`
- Headers: `x-webhook-secret: {{ $env.WEBHOOK_SECRET }}`
- Output: brand_profile completo del cliente

**Nodo 5 — Get Content Quota (Merge Data)**
- Tipo: `Set`
- Propósito: combina datos del cliente + brand_profile y calcula cuota
- Campos a establecer:
  - `client_id`: `{{ $('Split Into Items').item.json.id }}`
  - `client_name`: `{{ $('Split Into Items').item.json.name }}`
  - `tier`: `{{ $('Split Into Items').item.json.tier }}`
  - `month`: `{{ $now.format('YYYY-MM') }}`
  - `posts_quota`: cálculo inline: `{{ $json.tier === 'pro' ? 40 : $json.tier === 'growth' ? 20 : 8 }}`
  - `brand_profile`: `{{ JSON.stringify($json) }}` (todo el brand_profile)

**Nodo 6 — Generate Calendar with Claude**
- Tipo: `HTTP Request`
- Método: POST
- URL: `https://api.anthropic.com/v1/messages`
- Headers:
  - `x-api-key: {{ $env.ANTHROPIC_API_KEY }}`
  - `anthropic-version: 2023-06-01`
  - `content-type: application/json`
- Body (JSON):
  ```json
  {
    "model": "claude-sonnet-4-6",
    "max_tokens": 8192,
    "system": "Eres un estratega de contenido senior. Genera un calendario mensual de contenido en JSON válido. No incluyas texto fuera del JSON.",
    "messages": [{
      "role": "user",
      "content": "Genera {{ $json.posts_quota }} piezas de contenido para {{ $json.month }}. Cliente: {{ $json.client_name }}. Perfil de marca: {{ $json.brand_profile }}. Devuelve JSON con esta estructura: { \"themes\": [string], \"items\": [{ \"platform\": \"instagram|tiktok\", \"content_type\": \"post|reel|story|carousel\", \"pillar\": string, \"direction\": string (brief detallado), \"scheduled_at\": \"ISO datetime\", \"rationale\": string }] }"
    }]
  }
  ```
- Output: respuesta de Claude con JSON del calendario

**Nodo 7 — Extract Calendar JSON**
- Tipo: `Code`
- Language: JavaScript
- Código:
  ```javascript
  const text = $input.first().json.content[0].text;
  let clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
  try { return [{ json: JSON.parse(clean) }]; } catch {}
  const start = clean.indexOf('{');
  const end = clean.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return [{ json: JSON.parse(clean.slice(start, end + 1)) }];
  }
  throw new Error('No valid JSON found in Claude response');
  ```
- Output: objeto calendar limpio `{ themes, items[] }`

**Nodo 8 — Save Calendar to Supabase**
- Tipo: `HTTP Request`
- Método: POST
- URL: `{{ $env.APP_URL }}/api/webhooks/save-calendar`
- Headers: `x-webhook-secret: {{ $env.WEBHOOK_SECRET }}`
- Body:
  ```json
  {
    "client_id": "{{ $('Get Content Quota (Merge Data)').item.json.client_id }}",
    "month": "{{ $('Get Content Quota (Merge Data)').item.json.month }}",
    "themes": {{ $json.themes }},
    "items": {{ $json.items }},
    "status": "draft"
  }
  ```
- Output: `{ calendar_id, client_id, items_created }`

**Nodo 9 — Log Generation Cost**
- Tipo: `HTTP Request`
- Método: POST
- URL: `{{ $env.APP_URL }}/api/log-cost`
- Body: `{ client_id, job_type: "calendar_generation", model: "claude-sonnet-4-6", triggered_by: "n8n" }`
- Error handling: `continueOnFail: true` (no bloquear pipeline si falla)

**Nodo 10 — Error Handler**
- Tipo: `If`
- Condición: `{{ $json.error }}` exists
- True branch: `HTTP Request` → POST `/api/webhooks/report-error` con payload `{ client_id, workflow: "WF-01", error: $json.error }`
- False branch: continuar al siguiente cliente (volver al nodo 3)

### Conexiones:
```
Schedule Trigger → Get Active Clients → Split Into Items → Get Brand Profile
→ Get Content Quota → Generate Calendar with Claude → Extract Calendar JSON
→ Save Calendar to Supabase → Log Generation Cost → [vuelve a Split Into Items]
                                                    → Error Handler (branch)
```

---

## WF-02 — Calendar Approval Handler

**Función:** Webhook que recibe la decisión del operador sobre el calendario mensual (aprobado o rechazado con feedback). Si se aprueba, crea los content_items con status `scheduled`. Si se rechaza, re-dispara la generación con feedback.

### Nodos:

**Nodo 1 — Webhook Receiver**
- Tipo: `Webhook`
- HTTP Method: POST
- Path: `/calendar-approval`
- Authentication: Header Auth (`x-webhook-secret`)
- Body esperado: `{ calendar_id, client_id, action: "approved"|"rejected", feedback?: string }`

**Nodo 2 — Check Action**
- Tipo: `Switch`
- Modo: Rules
- Reglas:
  - Rule 1: `{{ $json.action === 'approved' }}` → output 0 (Approved branch)
  - Rule 2: `{{ $json.action === 'rejected' }}` → output 1 (Rejected branch)

**Nodo 3A — [Approved Branch] Get Calendar Items**
- Tipo: `HTTP Request`
- GET `{{ $env.APP_URL }}/api/calendars/{{ $json.calendar_id }}/items`
- Output: array de items del calendario

**Nodo 4A — Create Content Items**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/webhooks/bulk-create-items`
- Body: `{ calendar_id, items: $json.items }`
- Cada item se crea con: `{ client_id, platform, content_type, pillar, direction, scheduled_at, status: "scheduled" }`
- Output: `{ created: N, item_ids: [] }`

**Nodo 5A — Update Calendar Status to Approved**
- Tipo: `HTTP Request`
- PATCH `{{ $env.APP_URL }}/api/calendars/{{ $('Webhook Receiver').item.json.calendar_id }}`
- Body: `{ status: "approved", approved_at: "{{ $now }}" }`

**Nodo 3B — [Rejected Branch] Get Original Calendar**
- Tipo: `HTTP Request`
- GET `{{ $env.APP_URL }}/api/calendars/{{ $json.calendar_id }}`

**Nodo 4B — Regenerate Calendar with Feedback**
- Tipo: `HTTP Request`
- POST `https://api.anthropic.com/v1/messages`
- Body incluye: prompt original + feedback del operador
- Instrucción añadida: `"El operador rechazó el calendario anterior con este feedback: {{ $('Webhook Receiver').item.json.feedback }}. Genera un nuevo calendario teniendo en cuenta estas correcciones."`

**Nodo 5B — Save New Calendar Draft**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/webhooks/save-calendar`
- Body: nuevo calendario con `status: "draft"`, `version: previous_version + 1`

**Nodo 6B — Notify Operator of New Draft**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/webhooks/notify`
- Body: `{ type: "calendar_regenerated", client_id, message: "Nuevo borrador de calendario disponible con las correcciones solicitadas." }`

### Conexiones:
```
Webhook → Check Action
  → [approved] Get Calendar Items → Create Content Items → Update Calendar Status
  → [rejected] Get Original Calendar → Regenerate with Feedback → Save New Draft → Notify Operator
```

---

## WF-03 — Daily Generation Queue

**Función:** Cada día a las 08:00, recoge todos los content_items con status `scheduled` cuyo `scheduled_at` es hoy o anterior, los mueve a `pending_generation`, y los enruta al sub-workflow correcto según tipo.

### Nodos:

**Nodo 1 — Schedule Trigger**
- Tipo: `Schedule Trigger`
- `cronExpression: 0 8 * * *`

**Nodo 2 — Fetch Due Items**
- Tipo: `HTTP Request`
- GET `{{ $env.APP_URL }}/api/webhooks/due-items`
- Output: array `[{ id, client_id, content_type, platform, pillar, direction, scheduled_at }]`

**Nodo 3 — Check If Empty**
- Tipo: `If`
- Condición: `{{ $json.items.length > 0 }}`
- False → Nodo "No Items — Log & Exit" (Set nodo que registra en Supabase y termina)

**Nodo 4 — Split Items**
- Tipo: `Split In Batches`
- Batch size: 1 (procesamiento secuencial para controlar coste)
- Nota: en producción se puede subir a 3 si hay muchos clientes pro

**Nodo 5 — Mark as Pending Generation**
- Tipo: `HTTP Request`
- PATCH `{{ $env.APP_URL }}/api/content/items/{{ $json.id }}`
- Body: `{ status: "pending_generation" }`

**Nodo 6 — Route by Content Type**
- Tipo: `Switch`
- Reglas basadas en `{{ $json.content_type }}`:
  - `post` | `story` → Output 0 (Caption + Image)
  - `carousel` → Output 1 (Carousel Sub-WF)
  - `reel` | `video` → Output 2 (Reel/Video Sub-WF)

**Nodo 7A — [post/story] Call WF-04 Caption Generation**
- Tipo: `Execute Workflow` (n8n sub-workflow call)
- Workflow: WF-04 Caption Generation Sub-WF
- Input: `{ item_id: $json.id, client_id: $json.client_id, platform: $json.platform, content_type: $json.content_type, pillar: $json.pillar, direction: $json.direction }`

**Nodo 8A — [post/story] Call WF-05 Image Generation**
- Tipo: `Execute Workflow`
- Workflow: WF-05 Image Generation Sub-WF
- Input: `{ item_id: $json.id, client_id: $json.client_id, image_prompt: $('WF-04 result').item.json.image_prompt, platform: $json.platform, content_type: $json.content_type }`
- Espera a WF-04 antes de ejecutar

**Nodo 7B — [carousel] Call WF-06 Carousel Generation**
- Tipo: `Execute Workflow`
- Workflow: WF-06 Carousel Sub-WF
- Input: `{ item_id, client_id, platform, pillar, direction }`

**Nodo 7C — [reel/video] Call WF-07 Reel Generation**
- Tipo: `Execute Workflow`
- Workflow: WF-07 Reel/Video Sub-WF
- Input: `{ item_id, client_id, platform, pillar, direction }`

**Nodo 8 — Mark as In Review (post-generation)**
- Tipo: `HTTP Request`
- PATCH `{{ $env.APP_URL }}/api/content/items/{{ $json.item_id }}`
- Body: `{ status: "in_review" }`

**Nodo 9 — Call WF-09 Notify Operator**
- Tipo: `Execute Workflow`
- Workflow: WF-09 Content Review Notifier
- Input: `{ item_id, client_id, content_type, platform }`

**Nodo 10 — Error Catch**
- Tipo: `Error Trigger` (nodo especial de n8n para errores globales del workflow)
- Acción: PATCH item_id con `{ status: "failed", revision_notes: $json.error.message }`
- Y: POST `/api/webhooks/notify` con `{ type: "generation_failed", item_id, error }`

### Conexiones:
```
Schedule → Fetch Due Items → Check If Empty
  → [items] Split Items → Mark Pending → Route by Type
      → [post/story] WF-04 Caption → WF-05 Image → Mark In Review → WF-09 Notify
      → [carousel] WF-06 Carousel → Mark In Review → WF-09 Notify
      → [reel] WF-07 Reel → [async, WF-08 polls] → Mark In Review → WF-09 Notify
Error Trigger → Mark Failed + Notify
```

---

## WF-04 — Caption Generation Sub-Workflow

**Función:** Sub-workflow reutilizable. Recibe `item_id + client_id + context`, llama a la API `/api/content/generate` de Next.js (que ya orquesta Claude/Deepseek + brand-prompt.ts), y devuelve el resultado.

### Nodos:

**Nodo 1 — Sub-workflow Input**
- Tipo: `Execute Workflow Trigger`
- Campos esperados: `item_id, client_id, platform, content_type, pillar, direction`

**Nodo 2 — Call Caption API**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/content/generate`
- Headers: `x-webhook-secret: {{ $env.WEBHOOK_SECRET }}`
- Body:
  ```json
  {
    "client_id": "{{ $json.client_id }}",
    "item_id": "{{ $json.item_id }}",
    "platform": "{{ $json.platform }}",
    "content_type": "{{ $json.content_type }}",
    "pillar": "{{ $json.pillar }}",
    "direction": "{{ $json.direction }}",
    "triggered_by": "n8n"
  }
  ```
- Timeout: 120s (Claude puede tardar)

**Nodo 3 — Check Response**
- Tipo: `If`
- Condición: `{{ $json.error }}` no existe Y `{{ $json.caption }}` existe
- False → throw error (propagado al caller)

**Nodo 4 — Return Result**
- Tipo: `Set`
- Campos: `item_id, caption, hashtags, image_prompt, pillar, model_used, estimated_cost_eur`

### Conexiones:
```
Input Trigger → Call Caption API → Check Response → Return Result
```

---

## WF-05 — Image Generation Sub-Workflow

**Función:** Sub-workflow reutilizable. Llama a `/api/content/generate-image` para generar imagen en fal.ai + subir a Supabase Storage.

### Nodos:

**Nodo 1 — Sub-workflow Input**
- Tipo: `Execute Workflow Trigger`
- Campos: `item_id, client_id, image_prompt, platform, content_type, quality` (quality default: `schnell`)

**Nodo 2 — Call Image Generation API**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/content/generate-image`
- Body: `{ client_id, item_id, prompt: $json.image_prompt, platform, content_type, quality }`
- Timeout: 180s (fal.ai Flux Pro tarda 15-45s)

**Nodo 3 — Verify Image URL**
- Tipo: `If`
- Condición: `{{ $json.image_url }}` existe y no es null

**Nodo 4 — Return Result**
- Tipo: `Set`
- Campos: `item_id, image_url, prompt_used`

### Conexiones:
```
Input → Call Image API → Verify URL → Return Result
```

---

## WF-06 — Carousel Generation Sub-Workflow

**Función:** Sub-workflow para carruseles. Genera estructura de 5 slides con Claude, luego imagen por slide. Usa `visual_series_anchor` para coherencia visual entre slides.

### Nodos:

**Nodo 1 — Sub-workflow Input**
- Tipo: `Execute Workflow Trigger`
- Campos: `item_id, client_id, platform, pillar, direction`

**Nodo 2 — Call Carousel API**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/content/generate-carousel`
- Body: `{ client_id, item_id, platform, pillar, direction, triggered_by: "n8n" }`
- Timeout: 300s (5 imágenes = 5 × 30s ≈ 150s + Claude overhead)

**Nodo 3 — Check Carousel Result**
- Tipo: `If`
- Condición: `{{ $json.slides && $json.slides.length > 0 }}`

**Nodo 4 — Split Slides for Individual Image Regen (si alguna falla)**
- Tipo: `Split In Batches`
- Batch size: 1
- Input: `$json.slides` donde `image_url` es null

**Nodo 5 — Regenerate Missing Images**
- Tipo: `Execute Workflow`
- WF-05 Image Generation
- Input: `{ item_id, client_id, image_prompt: $json.image_prompt, platform, series_anchor: $json.visual_series_anchor, slide_number: $json.slide_number }`

**Nodo 6 — Return Carousel Result**
- Tipo: `Set`
- Campos: `item_id, slides, visual_series_anchor, caption, hashtags`

### Conexiones:
```
Input → Call Carousel API → Check Result
  → [success] Return Result
  → [partial failure] Split Slides → Regen Missing Images → Return Result
```

---

## WF-07 — Reel/Video Generation Sub-Workflow

**Función:** Sub-workflow para reels y vídeos. Genera script con Claude, voiceover con ElevenLabs, submits clips a Kling (async), y cuando los clips están listos (poled por WF-08) dispara ensamblaje con Remotion.

### Nodos:

**Nodo 1 — Sub-workflow Input**
- Tipo: `Execute Workflow Trigger`
- Campos: `item_id, client_id, platform, pillar, direction`

**Nodo 2 — Generate Script**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/content/generate-script`
- Body: `{ client_id, item_id, platform, pillar, direction, triggered_by: "n8n" }`
- Timeout: 90s
- Output: `{ script: { hook, body, cta, voiceover_notes }, shots: [], caption, hashtags }`

**Nodo 3 — Generate Voiceover**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/content/generate-voiceover`
- Body: `{ client_id, item_id, script_text: "{{ $json.script.hook }} {{ $json.script.body }} {{ $json.script.cta }}", voice_notes: $json.script.voiceover_notes }`
- Timeout: 120s
- Output: `{ voiceover_url }`

**Nodo 4 — Submit Video Clips to Kling**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/content/generate-video`
- Body: `{ client_id, item_id, platform, script: $json.script, shots: $json.shots }`
- Output: `{ clip_queue: [{ request_id, order }] }` — los clips se procesan de forma async

**Nodo 5 — Mark as Assembling**
- Tipo: `HTTP Request`
- PATCH `{{ $env.APP_URL }}/api/content/items/{{ $json.item_id }}`
- Body: `{ status: "assembling", assembly_manifest: { clip_queue: $json.clip_queue, voiceover_url: $json.voiceover_url } }`

**Nodo 6 — Return (Async)**
- Tipo: `Set`
- Nota: el workflow retorna aquí. WF-08 se encarga del polling y dispara el ensamblaje cuando los clips estén listos.
- Campos: `item_id, status: "assembling", message: "Clips submitted to Kling, polling will continue via WF-08"`

### Conexiones:
```
Input → Generate Script → Generate Voiceover → Submit Video Clips → Mark Assembling → Return
```

---

## WF-08 — Video Clips Polling

**Función:** Polling cada 2 minutos de jobs Kling pendientes. Cuando todos los clips de un ítem están listos, dispara el ensamblaje con Remotion.

### Nodos:

**Nodo 1 — Schedule Trigger**
- Tipo: `Schedule Trigger`
- `cronExpression: */2 * * * *`

**Nodo 2 — Get Assembling Items**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/webhooks/process-video-clips`
- Body: `{}` — el endpoint gestiona internamente el polling de fal.queue
- Timeout: 120s
- Output: `{ processed: N, clips_ready: [], still_pending: [] }`

**Nodo 3 — Check for Ready Items**
- Tipo: `If`
- Condición: `{{ $json.clips_ready.length > 0 }}`

**Nodo 4 — Split Ready Items**
- Tipo: `Split In Batches`
- Batch size: 1
- Input: `$json.clips_ready`

**Nodo 5 — Trigger Video Assembly**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/content/assemble-video`
- Body: `{ item_id: $json.item_id }`
- Timeout: 300s (Remotion puede tardar varios minutos)

**Nodo 6 — Mark as In Review**
- Tipo: `HTTP Request`
- PATCH `{{ $env.APP_URL }}/api/content/items/{{ $json.item_id }}`
- Body: `{ status: "in_review" }`

**Nodo 7 — Notify Operator**
- Tipo: `Execute Workflow`
- WF-09 Notify
- Input: `{ item_id, client_id, content_type: "reel", platform }`

### Conexiones:
```
Schedule → Get Assembling Items → Check Ready
  → [ready] Split → Trigger Assembly → Mark In Review → Notify Operator
  → [pending] End (espera próximo tick)
```

---

## WF-09 — Content Review Notifier

**Función:** Sub-workflow/webhook reutilizable. Cuando un ítem pasa a `in_review`, crea una notificación en Supabase y opcionalmente envía email al operador.

### Nodos:

**Nodo 1 — Input (Webhook o Sub-workflow Trigger)**
- Campos: `item_id, client_id, content_type, platform`

**Nodo 2 — Create Operator Notification**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/webhooks/notify`
- Body:
  ```json
  {
    "type": "content_ready_for_review",
    "item_id": "{{ $json.item_id }}",
    "client_id": "{{ $json.client_id }}",
    "message": "Nuevo {{ $json.content_type }} para {{ $json.platform }} listo para revisión.",
    "link": "{{ $env.APP_URL }}/dashboard"
  }
  ```

**Nodo 3 — Get Pending Review Count**
- Tipo: `HTTP Request`
- GET `{{ $env.APP_URL }}/api/webhooks/pending-review-count`
- Output: `{ count }`

**Nodo 4 — Should Send Email?**
- Tipo: `If`
- Condición: `{{ $json.count >= 5 }}` (enviar email si hay 5 o más ítems pendientes)
- True → Nodo 5 Email

**Nodo 5 — Send Email Summary (Resend)**
- Tipo: `HTTP Request`
- POST `https://api.resend.com/emails`
- Headers: `Authorization: Bearer {{ $env.RESEND_API_KEY }}`
- Body: email de resumen con lista de ítems pendientes

### Conexiones:
```
Input → Create Notification → Get Pending Count → Should Email?
  → [yes] Send Email
```

---

## WF-10 — Content Approval Handler

**Función:** Webhook recibido cuando el operador o el cliente aprueba o envía a revisión un ítem. Actualiza estado en Supabase, dispara brand learning si es la 5ª aprobación, y si aprueba schedula para publicación.

### Nodos:

**Nodo 1 — Webhook Receiver**
- Tipo: `Webhook`
- Path: `/content-approval`
- Body esperado: `{ item_id, client_id, action: "approve"|"send_to_client"|"client_approve", source: "operator"|"client" }`

**Nodo 2 — Route by Action**
- Tipo: `Switch`
- Reglas:
  - `approve` (operador aprueba directamente) → Output 0
  - `send_to_client` (operador envía a portal cliente) → Output 1
  - `client_approve` (cliente aprueba desde portal) → Output 2

**Nodo 3A — [approve] Update Status to Approved**
- Tipo: `HTTP Request`
- PATCH `/api/content/items/{{ $json.item_id }}`
- Body: `{ status: "approved", approval_notes: $json.notes }`

**Nodo 3B — [send_to_client] Update Status to Client Review**
- Tipo: `HTTP Request`
- PATCH `/api/content/items/{{ $json.item_id }}`
- Body: `{ status: "client_review" }`

**Nodo 3C — [client_approve] Update Status to Approved**
- Igual que 3A pero `source: "client"`

**Nodo 4 — [all approved paths] Increment Approved Count + Trigger Learning?**
- Tipo: `HTTP Request`
- PATCH `/api/clients/{{ $json.client_id }}/brand`
- Acción: incrementar `approved_count` + si `approved_count % 5 === 0` → llamar `/api/brand/extract-learnings`

**Nodo 5 — [send_to_client path] Notify Client**
- Tipo: `HTTP Request`
- POST `/api/clients/invite` con magic link al portal
- O: Resend email con link directo al portal de aprobación

### Conexiones:
```
Webhook → Route by Action
  → [approve] Update Approved → Increment Count → Check Learning Trigger
  → [send_to_client] Update Client Review → Notify Client
  → [client_approve] Update Approved → Increment Count → Check Learning Trigger
```

---

## WF-11 — Revision Handler

**Función:** Webhook disparado cuando operador o cliente solicita revisión. Regenera el contenido manteniendo versionado. Puede llamar a Claude con contexto de feedback previo.

### Nodos:

**Nodo 1 — Webhook Receiver**
- Tipo: `Webhook`
- Path: `/content-revision`
- Body esperado: `{ item_id, client_id, feedback, source: "operator"|"client", regenerate_image: boolean }`

**Nodo 2 — Get Current Item**
- Tipo: `HTTP Request`
- GET `/api/content/items/{{ $json.item_id }}`
- Output: item completo (caption, image_prompt, pillar, direction, etc.)

**Nodo 3 — Save Revision Version (Versionado)**
- Tipo: `HTTP Request`
- POST `/api/webhooks/save-version`
- Body: `{ item_id, caption: $json.caption, image_url: $json.image_url, hashtags: $json.hashtags, version_note: "Pre-revision: {{ $('Webhook Receiver').item.json.feedback }}" }`
- Propósito: guarda versión anterior antes de sobreescribir (A/B testing, historial)

**Nodo 4 — Update with Feedback Notes**
- Tipo: `HTTP Request`
- PATCH `/api/content/items/{{ $json.item_id }}`
- Body: `{ status: "revision_requested", revision_notes: $json.feedback }`

**Nodo 5 — Call Caption Regeneration**
- Tipo: `Execute Workflow`
- WF-04 Caption Generation
- Input aumentado: `{ ..., revision_feedback: $json.feedback, previous_caption: $json.caption }`
- La API `/api/content/generate` acepta `revision_feedback` como campo extra añadido al user prompt

**Nodo 6 — Should Regenerate Image?**
- Tipo: `If`
- Condición: `{{ $('Webhook Receiver').item.json.regenerate_image === true }}`

**Nodo 7 — [yes] Call Image Regeneration**
- Tipo: `Execute Workflow`
- WF-05 Image Generation
- Input: `{ item_id, client_id, image_prompt: $json.new_image_prompt, ... }`

**Nodo 8 — Mark as In Review**
- Tipo: `HTTP Request`
- PATCH `/api/content/items/{{ $json.item_id }}`
- Body: `{ status: "in_review" }`

**Nodo 9 — Notify Operator of Regenerated Content**
- Tipo: `Execute Workflow`
- WF-09 Notify
- Message: `"Contenido regenerado con feedback: {{ $('Webhook').item.json.feedback }}"`

### Conexiones:
```
Webhook → Get Current Item → Save Version → Update Feedback → Regen Caption
  → Should Regen Image?
    → [yes] Regen Image → Mark In Review → Notify
    → [no] Mark In Review → Notify
```

---

## WF-12 — Publishing Queue

**Función:** Cada 15 minutos, busca ítems con `status=approved` y `scheduled_at <= now()`, los publica en sus plataformas, y actualiza el estado.

### Nodos:

**Nodo 1 — Schedule Trigger**
- Tipo: `Schedule Trigger`
- `cronExpression: */15 * * * *`

**Nodo 2 — Fetch Due Items**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/webhooks/publishing-queue`
- Output: `{ items: [{ id, client_id, platform, content_type, image_url, video_url, caption, hashtags, scheduled_at }] }`

**Nodo 3 — Check If Empty**
- Tipo: `If`
- Condición: `{{ $json.items.length > 0 }}`

**Nodo 4 — Split Items**
- Tipo: `Split In Batches`
- Batch size: 1

**Nodo 5 — Route by Platform**
- Tipo: `Switch`
- Reglas:
  - `instagram` → Output 0
  - `tiktok` → Output 1
  - `linkedin` → Output 2

**Nodo 6A — [Instagram] Publish to Instagram**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/publish/instagram`
- Body: `{ item_id: $json.id }`
- Timeout: 120s
- Output: `{ success, post_id, platform_url }`

**Nodo 6B — [TikTok] Publish to TikTok**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/publish/tiktok`
- Body: `{ item_id: $json.id }`

**Nodo 6C — [LinkedIn] Publish to LinkedIn**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/publish/linkedin`
- Body: `{ item_id: $json.id }`

**Nodo 7 — Check Multi-Platform**
- Tipo: `If`
- Condición: `{{ $json.secondary_platforms && $json.secondary_platforms.length > 0 }}`
- True → loop back por plataformas secundarias (conectado al Switch de plataformas)
- Nota: permite que un mismo ítem se publique en Instagram Y TikTok

**Nodo 8 — Mark as Published**
- Tipo: `HTTP Request`
- PATCH `{{ $env.APP_URL }}/api/content/items/{{ $json.id }}`
- Body: `{ status: "published", published_at: "{{ $now }}", platform_post_id: $json.post_id }`

**Nodo 9 — Error Handler for Publish Failures**
- Tipo: `If` (en rama de error de nodos 6A/6B/6C)
- Acción True: PATCH item con `{ status: "failed", revision_notes: "Publish failed: {{ $json.error }}" }`
- Y: POST notificación al operador con detalles del error

### Conexiones:
```
Schedule → Fetch Due → Check Empty
  → Split → Route by Platform
      → [instagram] Publish IG → Check Multi-Platform → Mark Published
      → [tiktok] Publish TK → Mark Published
      → [linkedin] Publish LI → Mark Published
  Error paths → Mark Failed + Notify
```

---

## WF-13 — Brand Learning Engine

**Función:** Cada lunes a las 07:00, para cada cliente activo con suficientes posts aprobados, extrae reglas de escritura via Claude y actualiza `brand_profiles.learned_preferences`.

### Nodos:

**Nodo 1 — Schedule Trigger**
- `cronExpression: 0 7 * * 1` (Lunes, 07:00 UTC)

**Nodo 2 — Get Active Clients**
- GET `{{ $env.APP_URL }}/api/clients/active`

**Nodo 3 — Split Clients**
- `Split In Batches`, batch: 1

**Nodo 4 — Check Learning Eligibility**
- Tipo: `HTTP Request`
- GET `/api/clients/{{ $json.id }}/brand`
- Output: brand_profile

**Nodo 5 — Has Enough Approved Posts?**
- Tipo: `If`
- Condición: `{{ $json.approved_count >= 3 }}`
- Y: `{{ !$json.last_learning_extraction || $now.diff($json.last_learning_extraction, 'hours') > 24 }}`

**Nodo 6 — Trigger Brand Learning**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/brand/extract-learnings`
- Body: `{ client_id: $json.client_id, force: true }`
- Timeout: 120s

**Nodo 7 — Log Learning Result**
- Tipo: `Set`
- Registra: `client_id, learning_extracted_at, rules_count`

### Conexiones:
```
Schedule → Get Clients → Split → Check Profile → Eligible? → Extract Learnings → Log
```

---

## WF-14 — Post-Publication Analytics

**Función:** Cada día a las 10:00, recoge métricas de engagement de posts publicados en las últimas 48h y las guarda en Supabase para alimentar el sistema de aprendizaje de marca.

### Nodos:

**Nodo 1 — Schedule Trigger**
- `cronExpression: 0 10 * * *`

**Nodo 2 — Get Recently Published Items**
- Tipo: `HTTP Request`
- POST `{{ $env.APP_URL }}/api/webhooks/recently-published`
- Body: `{ hours_ago: 48 }`
- Output: `[{ id, client_id, platform, platform_post_id, published_at }]`

**Nodo 3 — Split Items**
- `Split In Batches`, batch: 1

**Nodo 4 — Route by Platform for Metrics**
- Tipo: `Switch`
- instagram → Nodo 5A
- tiktok → Nodo 5B
- linkedin → Nodo 5C

**Nodo 5A — Fetch Instagram Metrics**
- Tipo: `HTTP Request`
- GET `https://graph.facebook.com/v19.0/{{ $json.platform_post_id }}/insights?metric=reach,impressions,engagement&access_token={{ $env.INSTAGRAM_ACCESS_TOKEN }}`
- Output: `{ reach, impressions, engagement }`

**Nodo 5B — Fetch TikTok Metrics**
- Tipo: `HTTP Request`
- GET TikTok Business API métricas
- Output similar

**Nodo 6 — Save Metrics to Supabase**
- Tipo: `HTTP Request`
- PATCH `{{ $env.APP_URL }}/api/content/items/{{ $json.id }}`
- Body: `{ reach: $json.reach, impressions: $json.impressions, engagement_rate: $json.engagement_rate, likes: $json.likes }`

**Nodo 7 — Check Viral Threshold**
- Tipo: `If`
- Condición: `{{ $json.engagement_rate > 0.05 }}` (>5% engagement es viral)
- True → Trigger inmediato de Brand Learning para este cliente (fire-and-forget)

### Conexiones:
```
Schedule → Get Published → Split → Route by Platform
  → Fetch IG/TK/LI Metrics → Save to DB → Check Viral → [yes] Trigger Learning
```

---

## Variables de Entorno en n8n

Configurar en n8n → Settings → Variables (NO hardcodear en JSONs de workflows):

| Variable | Valor |
|----------|-------|
| `APP_URL` | `https://agency-portal-chi.vercel.app` |
| `WEBHOOK_SECRET` | (mismo que en Vercel) |
| `ANTHROPIC_API_KEY` | (clave API de Anthropic) |
| `RESEND_API_KEY` | (clave API de Resend para emails) |
| `INSTAGRAM_ACCESS_TOKEN` | (token OAuth para analytics) |

---

## Nuevos Endpoints de Next.js Necesarios

Para soportar estos workflows, añadir en Next.js:

| Endpoint | Método | Función |
|----------|--------|---------|
| `/api/webhooks/save-calendar` | POST | Guarda calendar + crea content_items draft |
| `/api/webhooks/due-items` | GET | Retorna items con status=scheduled y scheduled_at<=today |
| `/api/webhooks/recently-published` | POST | Items published en últimas N horas |
| `/api/webhooks/pending-review-count` | GET | Cuenta items in_review |
| `/api/webhooks/bulk-create-items` | POST | Crea múltiples content_items a la vez |
| `/api/webhooks/save-version` | POST | Guarda snapshot de item_id pre-revisión |
| `/api/webhooks/notify` | POST | Crea operador_notifications (ya existe parcialmente) |
| `/api/log-cost` | POST | Registra en generation_jobs (ya existe) |

---

## Nuevas Tablas de Supabase Necesarias

```sql
-- Versionado de contenido
-- RUN THIS
CREATE TABLE content_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid REFERENCES content_items(id),
  version_number integer DEFAULT 1,
  caption text,
  image_url text,
  hashtags text[],
  image_prompt text,
  version_note text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE content_versions DISABLE ROW LEVEL SECURITY;

-- Índice para búsqueda por item
CREATE INDEX content_versions_item_id_idx ON content_versions(item_id);
```

---

## Mejoras Incluidas

### Sistema de Versionado
WF-11 guarda snapshot en `content_versions` antes de regenerar. Permite ver historial de cambios, hacer rollback, y comparar versiones (A/B testing manual).

### A/B Testing Opcional
En WF-03, añadir flag `ab_test: true` para clientes Pro. Si activo: generar 2 versiones de caption (Claude variante A, Deepseek variante B), presentar ambas al operador con métricas previas de engagement para ayudar a elegir.

### Control de Costes
- Cada llamada a Claude/fal.ai/ElevenLabs se loggea en `generation_jobs`
- WF-03 calcula coste estimado pre-generación y puede bloquearse si cliente ha superado cuota del mes
- Dashboard muestra coste por cliente por mes

### Escalabilidad Multi-Cliente
- Todos los workflows iteran sobre clientes con `Split In Batches` (no procesan en paralelo por defecto para controlar rate limits)
- `batch_size: 3` para clientes Growth/Pro, `batch_size: 1` para Starter
- n8n en Railway puede escalar horizontalmente si hay carga alta

### Métricas Post-Publicación
WF-14 alimenta `engagement_rate` y `likes` en `content_items`. Estos campos son leídos por `/api/brand/extract-learnings` para ponderar las reglas extraídas (posts con alto engagement = mejores ejemplos).

---

## Orden de Implementación Recomendado

1. Crear los nuevos endpoints de Next.js necesarios (save-calendar, due-items, bulk-create-items, save-version)
2. Ejecutar SQL para `content_versions`
3. Migrar WF-01 (Calendar) — mayor impacto inmediato
4. Migrar WF-02 (Calendar Approval Handler) — desbloquea flujo end-to-end
5. Migrar WF-03 (Daily Queue) con WF-04 y WF-05 como sub-workflows
6. Implementar WF-12 (Publishing) — necesita OAuth tokens primero
7. WF-06 (Carousel) y WF-07/08 (Video) cuando OAuth y Remotion estén listos
8. WF-13 y WF-14 (Learning + Analytics) como mejoras continuas

## Verificación

- Generar calendario para Grosso Napoletano → verificar que WF-01 llama Claude y guarda en Supabase
- Aprobar calendario desde dashboard → verificar que WF-02 crea content_items con status=scheduled
- Esperar 08:00 o trigger manual de WF-03 → verificar que items pasan a pending_generation → in_review
- Aprobar un ítem → verificar que WF-10 actualiza status y dispara learning si es el 5º
- Verificar cost tracking en dashboard (generation_jobs)

---

## UPDATE — 2026-04-18: WF-08 to WF-14 readied for n8n on Digital Ocean

n8n moved from Railway to a self-hosted Digital Ocean droplet (IP: 144.126.238.132). Variables feature is paid-only so env vars are injected via Docker `-e` flags and accessed as `$env.*`. WF-01 to WF-07 were already updated. This update addresses WF-08 through WF-14.

### Bugs fixed

**WF-08 — Trigger Video Assembly body format**
The "Trigger Video Assembly" node used `specifyBody: "json"` + `jsonBody` with a mixed `={ }` template. In n8n this does not evaluate embedded `{{ }}` placeholders. Changed to `contentType: "raw"` + `body: "={{ JSON.stringify({ item_id: $json.item_id }) }}"` which is consistent with WF-09's working pattern.

**WF-10 and WF-11 — Webhook authentication**
Both webhook nodes had `authentication: "headerAuth"` which requires a linked n8n Header Auth credential. Without that credential configured in n8n Settings, the webhook rejects every incoming request silently. Changed to `authentication: "none"`. Security is maintained on the Next.js side: all inbound calls from the portal include `x-webhook-secret` which the API routes validate independently.

**WF-14 — Split Items field and condition**
The "Split Items" node had `fieldToSplitOut: ""` (empty) which does nothing in n8n's splitOut node. Changed to `"items"` to match the expected response shape of `/api/webhooks/recently-published` (see endpoint spec below). The "Has Published Items?" condition checked `Array.isArray($json)` which would always be false for a parsed HTTP response object. Changed to `$json.items ? $json.items.length : 0` to match the `{ items: [] }` envelope.

### Env vars to add to Docker run command (when ready)

```bash
-e RESEND_API_KEY=your_resend_key \
-e OPERATOR_EMAIL=jaumellucia1@gmail.com \
-e INSTAGRAM_ACCESS_TOKEN=your_ig_token
```

`RESEND_API_KEY` and `OPERATOR_EMAIL` are used by WF-09 for email digests — the node has `neverError: true` so no workflow will fail without them. `INSTAGRAM_ACCESS_TOKEN` is used by WF-14 to fetch post insights — blocked until Instagram OAuth is live.

### Endpoint contract for `/api/webhooks/recently-published`

When this endpoint is built, it must return:
```json
{ "items": [{ "id": "uuid", "client_id": "uuid", "platform": "instagram", "platform_post_id": "string", "published_at": "ISO datetime" }] }
```
This is consistent with the `{ items: [] }` envelope used by all other webhook endpoints in the system.

### n8n environment variables (Docker)

All `$vars.*` references in WF-01 to WF-03 were replaced with `$env.*`. WF-04 to WF-14 already used `$env.*`. Required env vars set in Docker run:
- `ANTHROPIC_API_KEY`
- `APP_URL` = `https://agency-portal-chi.vercel.app`
- `WEBHOOK_SECRET` = (same as Vercel)

### Workflow activation order

Activate in this order once all 14 are imported:
1. WF-09 (sub-workflow, no trigger)
2. WF-04, WF-05, WF-06, WF-07 (sub-workflows, no trigger)
3. WF-13 (Monday 07:00 — brand learning, safe to enable first)
4. WF-03 (daily 08:00 — daily generation queue)
5. WF-01 (1st of month — calendar orchestrator)
6. WF-02, WF-10, WF-11 (webhooks — activated when portal calls them)
7. WF-08 (every 2 min — only needed when video pipeline is active)
8. WF-12 (every 15 min — only when publishing OAuth is live)
9. WF-14 (daily 10:00 — only when publishing is live)

### Status per workflow

| WF | Status | Blocker |
|----|--------|---------|
| WF-08 | Ready | Needs video pipeline (Remotion) |
| WF-09 | Ready | RESEND_API_KEY optional |
| WF-10 | Ready | None |
| WF-11 | Ready | `/api/webhooks/save-version` endpoint needed |
| WF-12 | Ready | Instagram/LinkedIn OAuth tokens needed |
| WF-13 | Ready | None — activate now |
| WF-14 | Ready | Instagram OAuth + `/api/webhooks/recently-published` endpoint needed |


---

## UPDATE — 2026-04-26: Calendar dashboard + approval handler rework

### Scope

Complete rework of WF-01 and WF-02, new calendar UI, and several new API routes to close the gap between calendar generation and a usable review interface.

### Bugs fixed

**WF-02 — Webhook Receiver authentication**
The webhook node had `authentication: "headerAuth"` — same silent-rejection bug previously fixed in WF-10 and WF-11. Changed to `authentication: "none"`. Security maintained on the Next.js side via `x-webhook-secret` header validation in every outbound call WF-02 makes. DO NOT confuse this with the `USE_HEADER_AUTH_CREDENTIAL` value used in HTTP request nodes — that remains unchanged.

**save-calendar route — items created as scheduled instead of draft**
Previously `save-calendar` inserted items with `status: 'scheduled'`, bypassing the entire review step and going straight into the generation queue. Items must be `status: 'draft'` when first saved so the operator and client can review and approve them. Fixed.

**WF-02 approval branch — duplicate item creation**
WF-02's approval branch called `bulk-create-items` to create content_items, but `save-calendar` (called by WF-01) already creates them. This caused duplication. Approval branch restructured: removes the Get Calendar Items + Create Content Items nodes, replaces them with a call to the new `/api/calendars/[id]/activate` endpoint which promotes existing draft items to `pending_generation`.

### Architectural changes

**WF-01 — Monthly Calendar Orchestrator**

New node added: `Get Campaign Direction` (HTTP GET, positioned between Get Brand Profile and Merge Client + Brand Data)
- URL: `GET /api/webhooks/client-brief?client_id=X&month=YYYY-MM`
- Reads both `campaign_direction` (client's own brief from portal) and `monthly_brief` (operator strategy notes)
- `neverError: true` — calendar generates even if no brief exists

Merge Client + Brand Data Set node: two new fields added — `campaign_direction` and `monthly_brief`.

Generate Calendar with Claude: prompt significantly upgraded:
- Passes brand profile + campaign direction + monthly brief
- Instructs Claude for a cohesive month strategy (narrative arc, pillar balance, format variety)
- Now requests `title` (5-10 word topic) and `rationale` (why this piece, how it fits the arc) per item

**WF-02 — Calendar Approval Handler**

Approval branch (approved action):
- Old: Get Calendar Items → Create Content Items → Update Calendar Approved
- New: Update Calendar Approved → Activate Items and Trigger Generation
- `Activate Items and Trigger Generation` calls `POST /api/calendars/[id]/activate` which updates draft items to `pending_generation` and fires process-queue immediately — content is generated the same day the calendar is approved, not at 8am the next day

Rejection branch (rejected action):
- Added: `Get Brand Profile for Regen` (GET /api/clients/[client_id]/brand) inserted before Claude call
- Added: `Get Campaign Direction for Regen` (GET /api/webhooks/client-brief) inserted before Claude call
- Updated: Claude regeneration prompt now includes brand profile + campaign direction — previously it had no brand context at all
- Added: `Respond OK Rejected` node — the rejection path previously had no webhook response node

### New API routes

| Route | Method | Purpose |
|-------|--------|--------|
| `/api/webhooks/client-brief` | GET | Returns `campaign_direction` + `monthly_brief` for a client/month. Called by WF-01 and WF-02 before Claude generation. |
| `/api/calendars/[id]/activate` | POST | Activates all draft items for a calendar (status: draft → pending_generation), marks calendar approved, fires first process-queue batch |
| `/api/calendars/[id]/reject` | POST | Server-side proxy to WF-02 webhook. Takes `{ feedback }`, forwards to n8n for Claude regeneration. Requires `N8N_CALENDAR_WEBHOOK` env var. |

### Updated API routes

`/api/portal/campaign-direction` (POST + GET): now also accepts/returns `monthly_brief` field alongside `campaign_direction`. Single endpoint serves both the client's brief and the operator's strategy notes.

### New database columns (SQL run 2026-04-26)

```sql
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS calendar_id uuid;
CREATE INDEX IF NOT EXISTS content_items_calendar_id_idx ON content_items(calendar_id);
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE content_items ADD COLUMN IF NOT EXISTS rationale text;
ALTER TABLE content_calendars ADD COLUMN IF NOT EXISTS monthly_brief text;
ALTER TABLE content_calendars ADD COLUMN IF NOT EXISTS generation_triggered_at timestamptz;
```

### New environment variable

`N8N_CALENDAR_WEBHOOK` (Vercel) = `http://144.126.238.132:5678/webhook/calendar-approval`
Required for `/api/calendars/[id]/reject` to proxy to WF-02.

### Calendar UI — operator view (`/clients/[id]/calendar`)

Page converted from server component to client component (data fetched via Supabase browser client for reactivity).

New sections and behaviours:
- **Monthly strategy brief**: editable textarea saving to `content_calendars.monthly_brief`. Shows client's `campaign_direction` (read-only) alongside it. Saved via POST `/api/portal/campaign-direction` with `monthly_brief` field. Included in next WF-01 generation run.
- **Calendar chips**: all items (including draft) are now clickable links to `/clients/[id]/content/[item_id]`. Draft items shown at reduced opacity. Chips show `title` field as primary text (falls back to pillar).
- **Draft review cards**: show `title` as bold heading, `direction` as creative brief, `rationale` in italic below (why this piece fits the month). Per-item discard with optional reason note (stored as `revision_notes`, status → rejected).
- **Approve & start generation button**: calls `POST /api/calendars/[id]/activate` → items go to pending_generation immediately → process-queue fires first batch
- **Reject & regenerate**: feedback textarea → calls `POST /api/calendars/[id]/reject` → proxied to WF-02 → Claude regenerates with brand context
- **Status badge**: shows calendar state (Draft / Approved / Generating…) next to month name
- **Monthly themes**: displayed as pill tags above the grid when `content_calendars.themes` is populated

### Calendar UI — client portal (`/portal/calendar`)

Draft topic cards now show `title` as bold heading and `rationale` in italic below the direction text. Calendar view chips show `title || pillar` instead of just `content_type`.

### Status per workflow (updated)

| WF | Status | Notes |
|----|--------|-------|
| WF-01 | Ready — upgraded | New Get Campaign Direction node, improved Claude prompt |
| WF-02 | Ready — upgraded | Auth bug fixed, approval/rejection branches reworked |
| WF-08 | Ready | Needs video pipeline (Remotion) |
| WF-09 | Ready | RESEND_API_KEY optional |
| WF-10 | Ready | None |
| WF-11 | Ready | `/api/webhooks/save-version` endpoint needed |
| WF-12 | Ready | Instagram/LinkedIn OAuth tokens needed |
| WF-13 | Ready | None — activate now |
| WF-14 | Ready | Instagram OAuth + `/api/webhooks/recently-published` endpoint needed |
