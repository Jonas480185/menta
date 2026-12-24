/** Contact sheets: all shots of an area next to each other, so a review needs few images. */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser } from "@playwright/test";
import type { Device } from "./states";

export interface Shot {
  area: string;
  state: string;
  device: Device;
  theme: "light" | "dark";
  file: string;
}

const LAYOUT = {
  // Image width in the sheet; max-height is about two screens of the device.
  mobile: { image: 200, maxHeight: 866, columns: 4, perSheet: 8 },
  desktop: { image: 480, maxHeight: 620, columns: 2, perSheet: 8 },
} as const;

const escape = (value: string) => value.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function buildSheets(
  browser: Browser,
  shots: Shot[],
  outDir: string,
  workDir: string,
): Promise<string[]> {
  const groups = new Map<string, Shot[]>();
  for (const shot of shots) {
    const key = `${shot.area}-${shot.device}`;
    groups.set(key, [...(groups.get(key) ?? []), shot]);
  }
  const written: string[] = [];
  const page = await browser.newPage();
  for (const [key, group] of groups) {
    const layout = LAYOUT[group[0].device];
    const names = [...new Set(group.map((s) => s.state))];
    for (let start = 0, part = 1; start < names.length; start += layout.perSheet, part++) {
      const cells = names.slice(start, start + layout.perSheet).map((name) => {
        const images = group
          .filter((s) => s.state === name)
          .sort((a, b) => b.theme.localeCompare(a.theme)) // light first
          .map((s) => `<div class="shot"><img src="${pathToFileURL(s.file).href}"></div>`);
        return `<figure><figcaption>${escape(`${group[0].area}-${name}`)}</figcaption><div class="pair">${images.join("")}</div></figure>`;
      });
      const columns = Math.min(layout.columns, cells.length);
      const html = `<!doctype html><meta charset="utf-8"><style>
        body{margin:0;padding:16px;background:#8a8f8c;font:600 14px system-ui;width:max-content}
        main{display:grid;grid-template-columns:repeat(${columns},max-content);gap:20px;align-items:start}
        figure{margin:0}figcaption{margin-bottom:6px;color:#000}
        .pair{display:flex;gap:4px;align-items:flex-start}
        .shot{max-height:${layout.maxHeight}px;overflow:hidden}
        img{display:block;width:${layout.image}px}
      </style><main>${cells.join("")}</main>`;
      const htmlFile = path.join(workDir, `${key}.html`);
      writeFileSync(htmlFile, html);
      await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });
      const file = path.join(outDir, `${key}${names.length > layout.perSheet ? `-${part}` : ""}.png`);
      const box = await page.locator("body").boundingBox();
      const size = { width: Math.ceil(box!.width), height: Math.ceil(box!.height) };
      // Headless Chrome tiles the last pixels when the viewport is exactly as high as the
      // capture, so keep some room below and clip to the content.
      await page.setViewportSize({ width: size.width, height: size.height + 200 });
      await page.screenshot({ path: file, clip: { x: 0, y: 0, ...size } });
      written.push(file);
    }
  }
  await page.close();
  return written;
}
