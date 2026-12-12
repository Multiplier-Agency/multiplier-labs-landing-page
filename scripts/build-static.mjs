import { cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const PUBLIC_FILES = [
  ["multiplier-labs-landing-page.html", "index.html"],
  ["labs-analytics.js", "labs-analytics.js"],
];

const PUBLIC_DIRECTORIES = ["assets", "fonts", "images"];

const CALENDAR_PREVIEW_URL = "https://multiplier-culture-calendar.team-multipl-2472.chatgpt.site/";

function renderCalendarLinks(html, preview) {
  const menu = `<li><a class="nav-tool-link" href="${CALENDAR_PREVIEW_URL}" target="_blank" rel="noopener" onclick="closeNav()"><span>The Culture Calendar</span><span class="nav-tool-status">Preview</span></a></li>`;
  const status = '<div class="soon-flag">Preview</div>';
  const action = `<a href="${CALENDAR_PREVIEW_URL}" class="tool-cta waitlist" target="_blank" rel="noopener">Open preview →</a>`;

  return html
    .replace(/<!-- calendar-menu -->(.*?)<!-- \/calendar-menu -->/, (_, original) => preview ? menu : original)
    .replace(/<!-- calendar-status -->(.*?)<!-- \/calendar-status -->/, (_, original) => preview ? status : original)
    .replace(/<!-- calendar-action -->(.*?)<!-- \/calendar-action -->/, (_, original) => preview ? action : original);
}

async function copyDirectoryIfPresent(source, destination) {
  try {
    if (!(await stat(source)).isDirectory()) return;
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
  await cp(source, destination, { recursive: true });
}

export async function buildStaticSite({
  environment = process.env.VERCEL_ENV,
  outputDirectory = join(projectRoot, "dist"),
} = {}) {
  const resolvedOutput = resolve(outputDirectory);
  if (resolvedOutput === projectRoot) {
    throw new Error("Refusing to use the project root as the build output directory.");
  }

  const preview = environment !== "production";
  const discoveryVariant = preview ? "preview" : "production";

  await rm(resolvedOutput, { recursive: true, force: true });
  await mkdir(resolvedOutput, { recursive: true });

  for (const [source, destination] of PUBLIC_FILES) {
    await cp(join(projectRoot, source), join(resolvedOutput, destination));
  }

  const htmlPath = join(resolvedOutput, "index.html");
  const html = await readFile(htmlPath, "utf8");
  const calendarHtml = renderCalendarLinks(html, preview);
  await writeFile(htmlPath, preview
    ? calendarHtml.replace('class="tool-badge badge-new"', 'class="tool-badge badge-new" data-preview-new="true"')
    : calendarHtml);

  for (const filename of ["robots.txt", "sitemap.xml", "llms.txt"]) {
    const extensionIndex = filename.lastIndexOf(".");
    const variantFilename = `${filename.slice(0, extensionIndex)}-${discoveryVariant}${filename.slice(extensionIndex)}`;
    await cp(join(projectRoot, variantFilename), join(resolvedOutput, filename));
  }

  for (const directory of PUBLIC_DIRECTORIES) {
    await copyDirectoryIfPresent(
      join(projectRoot, directory),
      join(resolvedOutput, directory),
    );
  }

  return resolvedOutput;
}

const executedDirectly = process.argv[1]
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (executedDirectly) {
  await buildStaticSite();
}
