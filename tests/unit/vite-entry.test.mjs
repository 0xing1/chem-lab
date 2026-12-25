import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = resolve(import.meta.dirname, '../..');
const viteEntrypoint = join(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');

describe('Vite offline entry', () => {
  it('builds the 3D app as one self-contained HTML file', () => {
    rmSync(join(projectRoot, 'dist'), { recursive: true, force: true });
    execFileSync(process.execPath, [viteEntrypoint, 'build'], { cwd: projectRoot, encoding: 'utf8', timeout: 25_000 });

    const outputPath = join(projectRoot, 'dist', '高中化学虚拟实验室.html');
    const html = readFileSync(outputPath, 'utf8');
    expect(html).toContain('<title>反应场 · 开放式 3D 化学实验室</title>');
    expect(html).toMatch(/<script type="application\/json" id="lab-data">/);
    expect(html).toContain('id="root"');
    expect(html).toContain('React');
    expect(html).not.toMatch(/<script[^>]+src=["'][^"']+["']/i);
    expect(html).not.toMatch(/<link[^>]+href=["'][^"']+\.css["']/i);
  }, 30_000);
});
