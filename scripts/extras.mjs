// Adds the panels lowlighter/metrics can no longer render to its metrics.svg:
//   - coding habits: commits per hour of day and per weekday (last DAYS days)
//   - PageSpeed: Lighthouse scores for the portfolio
//   - mastered technologies: icon grid
// The panels are injected into the card's HTML (before its footer), so the
// result is one card. Only aggregate counts are written: no repository names.
//
// Usage: node scripts/extras.mjs <in.svg> <out.svg> [lighthouse.json]
// Env:   GITHUB_TOKEN (needs `repo` to count private commits)

import {readFile, writeFile} from "node:fs/promises"

const [input, output, lighthousePath] = process.argv.slice(2)
const TOKEN = process.env.GITHUB_TOKEN
const DAYS = 30
const REPOS = 40
const TIMEZONE = "Africa/Cairo"
const SITE = "https://shaltoutdev.com"
const PAGESPEED_CACHE = new URL("../data/pagespeed.json", import.meta.url)
const ICONS = "vue,nuxtjs,ts,js,nodejs,express,mongodb,postgres,redis,tailwind,flutter,dart,rust,tauri,python,bun,docker,linux,git,figma"
const MARK = "<!--extras-->"

// ---------------------------------------------------------------- data

async function graphql(query, variables = {}, attempt = 1) {
  try {
    const response = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: {Authorization: `bearer ${TOKEN}`, "Content-Type": "application/json"},
      body: JSON.stringify({query, variables}),
    })
    const json = await response.json()
    if (json.errors) throw new Error(json.errors.map(e => e.message).join("; "))
    return json.data
  }
  catch (error) {
    if (attempt >= 4) throw error
    await new Promise(r => setTimeout(r, 1000 * attempt))
    return graphql(query, variables, attempt + 1)
  }
}

async function commitDates() {
  const since = new Date(Date.now() - DAYS * 864e5).toISOString()
  const {viewer} = await graphql(`query($n:Int!){viewer{id repositories(first:$n, ownerAffiliations:OWNER, orderBy:{field:PUSHED_AT, direction:DESC}){nodes{id pushedAt}}}}`, {n: REPOS})
  const repos = viewer.repositories.nodes.filter(r => r.pushedAt >= since)
  const dates = []
  for (const repo of repos) {
    let cursor = null
    do {
      const {node} = await graphql(
        `query($id:ID!,$author:ID!,$since:GitTimestamp!,$cursor:String){node(id:$id){... on Repository{defaultBranchRef{target{... on Commit{history(first:100, after:$cursor, since:$since, author:{id:$author}){pageInfo{hasNextPage endCursor} nodes{committedDate}}}}}}}}`,
        {id: repo.id, author: viewer.id, since, cursor},
      )
      const history = node?.defaultBranchRef?.target?.history
      if (!history) break
      dates.push(...history.nodes.map(n => n.committedDate))
      cursor = history.pageInfo.hasNextPage ? history.pageInfo.endCursor : null
    } while (cursor)
  }
  return dates
}

function habits(dates) {
  const hours = Array(24).fill(0)
  const days = Array(7).fill(0) // Sunday first
  const hourFormat = new Intl.DateTimeFormat("en-GB", {timeZone: TIMEZONE, hour: "2-digit", hourCycle: "h23"})
  const dayFormat = new Intl.DateTimeFormat("en-US", {timeZone: TIMEZONE, weekday: "short"})
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  for (const date of dates) {
    const d = new Date(date)
    hours[Number(hourFormat.format(d))]++
    days[names.indexOf(dayFormat.format(d))]++
  }
  return {hours, days, total: dates.length}
}

async function pagespeed() {
  try {
    const report = JSON.parse(await readFile(lighthousePath, "utf8"))
    const pick = id => Math.round((report.categories?.[id]?.score ?? NaN) * 100)
    const scores = {performance: pick("performance"), accessibility: pick("accessibility"), "best-practices": pick("best-practices"), seo: pick("seo")}
    if (Object.values(scores).every(Number.isFinite)) {
      await writeFile(PAGESPEED_CACHE, JSON.stringify(scores, null, 2) + "\n")
      return scores
    }
  }
  catch {}
  try {
    return JSON.parse(await readFile(PAGESPEED_CACHE, "utf8")) // last good run
  }
  catch {
    return null
  }
}

async function icons() {
  try {
    const response = await fetch(`https://skillicons.dev/icons?i=${ICONS}&perline=10`)
    if (!response.ok) return null
    return Buffer.from(await response.text()).toString("base64")
  }
  catch {
    return null
  }
}

// ---------------------------------------------------------------- render

const ICON = {
  bulb: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16"><path fill-rule="evenodd" d="M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 01-1.484.211c-.04-.282-.163-.547-.37-.847a8.695 8.695 0 00-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.75.75 0 01-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75zM6 15.25a.75.75 0 01.75-.75h2.5a.75.75 0 010 1.5h-2.5a.75.75 0 01-.75-.75zM5.75 12a.75.75 0 000 1.5h4.5a.75.75 0 000-1.5h-4.5z"/></svg>`,
  rocket: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16"><path fill-rule="evenodd" d="M14.064 0a8.75 8.75 0 00-6.187 2.563l-.459.458c-.314.314-.616.641-.904.979H3.31a1.75 1.75 0 00-1.49.833L.11 7.607a.75.75 0 00.418 1.11l3.102.954c.037.051.079.1.124.145l2.429 2.428c.046.046.094.088.145.125l.954 3.102a.75.75 0 001.11.418l2.774-1.707a1.75 1.75 0 00.833-1.49V9.485c.338-.288.665-.59.979-.904l.458-.459A8.75 8.75 0 0016 1.936V1.75A1.75 1.75 0 0014.25 0h-.186zM10.5 10.625c-.088.06-.177.118-.266.175l-2.35 1.521.548 1.783 1.949-1.2a.25.25 0 00.119-.213v-2.066zM3.678 8.116L5.2 5.766c.058-.09.117-.178.176-.266H3.309a.25.25 0 00-.213.119l-1.2 1.95 1.782.547zm5.26-4.493A7.25 7.25 0 0114.063 1.5h.186a.25.25 0 01.25.25v.186a7.25 7.25 0 01-2.123 5.127l-.459.458a15.21 15.21 0 01-2.499 2.02l-2.317 1.5-2.143-2.143 1.5-2.317a15.25 15.25 0 012.02-2.5l.458-.458h.002zM12 5a1 1 0 11-2 0 1 1 0 012 0zm-8.44 9.56a1.5 1.5 0 10-2.12-2.12c-.734.73-1.047 2.332-1.15 3.003a.23.23 0 00.265.265c.671-.103 2.273-.416 3.005-1.148z"/></svg>`,
  link: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16"><path fill-rule="evenodd" d="M7.775 3.275a.75.75 0 001.06 1.06l1.25-1.25a2 2 0 112.83 2.83l-2.5 2.5a2 2 0 01-2.83 0 .75.75 0 00-1.06 1.06 3.5 3.5 0 004.95 0l2.5-2.5a3.5 3.5 0 00-4.95-4.95l-1.25 1.25zm-4.69 9.64a2 2 0 010-2.83l2.5-2.5a2 2 0 012.83 0 .75.75 0 001.06-1.06 3.5 3.5 0 00-4.95 0l-2.5 2.5a3.5 3.5 0 004.95 4.95l1.25-1.25a.75.75 0 00-1.06-1.06l-1.25 1.25a2 2 0 01-2.83 0z"/></svg>`,
  telescope: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16"><path fill-rule="evenodd" d="M14.184 1.143a1.75 1.75 0 00-2.502-.57L.912 7.916a1.75 1.75 0 00-.53 2.32l.447.775a1.75 1.75 0 002.275.702l11.745-5.656a1.75 1.75 0 00.757-2.451l-1.422-2.464zm-1.657.669a.25.25 0 01.358.081l1.422 2.464a.25.25 0 01-.108.35l-2.016.97-1.505-2.605 1.85-1.26zM9.436 3.92l1.391 2.41-5.42 2.61-.942-1.63 4.97-3.39zM3.222 8.157l-1.466 1a.25.25 0 00-.075.33l.447.775a.25.25 0 00.325.1l1.598-.769-.83-1.436zm6.253 2.306a.75.75 0 00-.944-.252l-1.809.87a.75.75 0 00-.293.253L4.38 14.326a.75.75 0 101.238.848l1.881-2.75v2.826a.75.75 0 001.5 0v-2.826l1.881 2.75a.75.75 0 001.238-.848l-2.644-3.863z"/></svg>`,
  clock: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16"><path fill-rule="evenodd" d="M1.5 8a6.5 6.5 0 1113 0 6.5 6.5 0 01-13 0zM8 0a8 8 0 100 16A8 8 0 008 0zm.5 4.75a.75.75 0 00-1.5 0v3.5a.75.75 0 00.471.696l2.5 1a.75.75 0 00.557-1.392L8.5 7.742V4.75z"/></svg>`,
}

const GREEN = "#40c463"
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")

function bars(values, labels, {width, height}) {
  const max = Math.max(1, ...values)
  const slot = width / values.length
  const bar = Math.min(10, slot * 0.55)
  const top = 12, bottom = 14, plot = height - top - bottom
  const items = values.map((v, i) => {
    const x = i * slot + slot / 2
    const h = v ? Math.max(3, (v / max) * plot) : 0
    const y = top + plot - h
    return `${v ? `<rect x="${(x - bar / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bar.toFixed(1)}" height="${h.toFixed(1)}" rx="${(bar / 2).toFixed(1)}" fill="${GREEN}"/><text x="${x.toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" font-size="9" fill="#999">${v}</text>` : ""}`
      + `<text x="${x.toFixed(1)}" y="${height - 2}" text-anchor="middle" font-size="9" fill="#999">${labels[i]}</text>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block;margin:2px auto 0">${items.join("")}</svg>`
}

function gauge(score, label) {
  const color = score >= 90 ? "#2ea043" : score >= 50 ? "#d29922" : "#da3633"
  const r = 20, c = 2 * Math.PI * r
  return `<div style="display:flex;flex-direction:column;align-items:center;flex:1 1 0">
    <svg xmlns="http://www.w3.org/2000/svg" width="50" height="50" viewBox="0 0 50 50">
      <circle cx="25" cy="25" r="${r}" fill="none" stroke="${color}" stroke-opacity=".2" stroke-width="4"/>
      <circle cx="25" cy="25" r="${r}" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(c * score / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 25 25)"/>
      <text x="25" y="30" text-anchor="middle" font-size="14" font-weight="600" fill="${color}">${score}</text>
    </svg>
    <span style="font-size:12px;margin-top:2px">${label}</span>
  </div>`
}

function render({hours, days, total}, scores, iconData) {
  const peak = hours.indexOf(Math.max(...hours))
  const period = peak < 6 ? "at night" : peak < 12 ? "in the morning" : peak < 18 ? "in the afternoon" : "in the evening"
  const busiest = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][days.indexOf(Math.max(...days))]
  const h2 = (icon, text) => `<h2 class="field">${icon}${text}</h2>`
  const h3 = text => `<h3 class="field" style="justify-content:center;margin-top:6px">${text}</h3>`
  const field = (icon, text) => `<div class="field">${icon}${text}</div>`

  const left = `<section style="flex:1 1 0">
    ${h2(ICON.bulb, "Coding habits and recent activity")}
    ${h3(`Commit activity per time of the day <small style="display:inline;margin-left:4px">(last ${DAYS} days, ${TIMEZONE.split("/")[1]} time)</small>`)}
    ${bars(hours, hours.map((_, i) => String(i).padStart(2, "0")), {width: 460, height: 72})}
    <div class="row">
      <section style="flex:1 1 0">
        ${h3("Commit activity per day")}
        ${bars([...days.slice(1), days[0]], ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], {width: 220, height: 72})}
      </section>
      <section style="flex:1 1 0;padding-top:30px">
        ${field(ICON.clock, `${total.toLocaleString("en-US")} commits in ${DAYS} days`)}
        ${field(ICON.clock, `Mostly codes ${period}`)}
        ${field(ICON.clock, `Busiest day: ${busiest}`)}
      </section>
    </div>
  </section>`

  const right = `<section style="flex:1 1 0">
    ${scores ? `${h2(ICON.rocket, "PageSpeed Insights")}
    ${field(ICON.link, SITE.replace("https://", ""))}
    <div style="display:flex;margin:6px 0 4px">
      ${gauge(scores.performance, "Performance")}${gauge(scores.accessibility, "Accessibility")}${gauge(scores["best-practices"], "Best Practices")}${gauge(scores.seo, "SEO")}
    </div>` : ""}
    ${iconData ? `${h2(ICON.telescope, "Mastered technologies")}
    <img src="data:image/svg+xml;base64,${iconData}" width="440" style="display:block;margin:6px 0 0 12px"/>` : ""}
  </section>`

  return `${MARK}<div class="row" style="height:${HEIGHT}px;overflow:hidden;align-items:flex-start">${left}${right}</div>${MARK}`
}

const HEIGHT = 260

// ---------------------------------------------------------------- main

const svg = await readFile(input, "utf8")
if (svg.includes(MARK)) throw new Error("input already contains extras; pass a fresh render")
const [dates, scores, iconData] = await Promise.all([commitDates(), pagespeed(), icons()])
const block = render(habits(dates), scores, iconData)
if (!svg.includes("<footer>")) throw new Error("footer not found in metrics.svg")
const out = svg
  .replace("<footer>", `${block}<footer>`)
  .replace(/(<svg[^>]*?height=")(\d+)(")/, (_, a, h, b) => `${a}${Number(h) + HEIGHT}${b}`)
await writeFile(output, out)
console.log(`extras: ${dates.length} commits, pagespeed ${scores ? JSON.stringify(scores) : "unavailable"}, icons ${iconData ? "ok" : "unavailable"}`)
